// app/routes/app.collection_add.tsx
import { useState } from "react";
import type { ActionFunctionArgs } from "react-router";
import { redirect, Form, useActionData } from "react-router";
import {
  Page,
  Card,
  FormLayout,
  TextField,
  Button,
  ChoiceList,
  Banner,
  Box,
  BlockStack,
  Select,
  InlineStack,
  ButtonGroup,
  Text,
} from "@shopify/polaris";
import { DeleteIcon } from "@shopify/polaris-icons";
import { authenticate } from "../shopify.server";

// GraphQL mutation
const CREATE_COLLECTION = `
  mutation collectionCreate($input: CollectionInput!) {
    collectionCreate(input: $input) {
      collection {
        id
        title
        handle
        descriptionHtml
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Types
interface ConditionRule {
  column: string;
  relation: string;
  condition: string;
}

interface MetafieldInput {
  namespace: string;
  key: string;
  value: string;
  type: string;
}

interface CollectionInput {
  title: string;
  descriptionHtml?: string;
  ruleSet?: {
    appliedDisjunctively: boolean;
    rules: ConditionRule[];
  };
  metafields?: MetafieldInput[];
}

interface GraphQLResponse {
  data?: {
    collectionCreate: {
      collection?: {
        id: string;
        title: string;
        handle: string;
      };
      userErrors?: Array<{
        field: string;
        message: string;
      }>;
    };
  };
  errors?: Array<{ message: string }>;
}

// Available options for conditions
const COLUMN_OPTIONS = [
  { label: "Tag", value: "tag" },
  { label: "Title", value: "title" },
  { label: "Type", value: "type" },
  { label: "Vendor", value: "vendor" },
  { label: "Price", value: "variant_price" },
  { label: "Compare at Price", value: "variant_compare_at_price" },
  { label: "Weight", value: "variant_weight" },
  { label: "Inventory Stock", value: "variant_inventory" },
  { label: "Variant Title", value: "variant_title" },
];

const RELATION_OPTIONS = [
  { label: "Is equal to", value: "equals" },
  { label: "Is not equal to", value: "not_equals" },
  { label: "Is greater than", value: "greater_than" },
  { label: "Is less than", value: "less_than" },
  { label: "Starts with", value: "starts_with" },
  { label: "Ends with", value: "ends_with" },
  { label: "Contains", value: "contains" },
  { label: "Does not contain", value: "not_contains" },
];

const PRICE_RELATION_OPTIONS = [
  { label: "Is equal to", value: "equals" },
  { label: "Is greater than", value: "greater_than" },
  { label: "Is less than", value: "less_than" },
  { label: "Is not equal to", value: "not_equals" },
];

// Action to handle form submission - FIXED null safety
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();

  console.log("Form data received:", Object.fromEntries(formData.entries()));

  const title = formData.get("title") as string;
  const description = formData.get("description") as string;
  const collectionType = formData.get("collectionType") as string;
  const category = formData.get("category") as string;
  const theme = formData.get("theme") as string;

  if (!title) {
    return {
      errors: ["Title is required"],
    };
  }

  // Parse conditions from form data
  const conditions: ConditionRule[] = [];
  let conditionIndex = 0;
  
  while (formData.get(`conditions[${conditionIndex}][column]`)) {
    const column = formData.get(`conditions[${conditionIndex}][column]`) as string;
    const relation = formData.get(`conditions[${conditionIndex}][relation]`) as string;
    const condition = formData.get(`conditions[${conditionIndex}][condition]`) as string;
    
    if (column && relation && condition) {
      conditions.push({
        column,
        relation,
        condition,
      });
    }
    conditionIndex++;
  }

  console.log("Parsed conditions:", conditions);

  const input: any = {
    title: title.trim(),
  };

  // Add description if provided
  if (description && description.trim()) {
    input.descriptionHtml = description.trim();
  }

  // Add rules for SMART collections
  if (collectionType === "SMART") {
    if (conditions.length > 0) {
      input.ruleSet = {
        appliedDisjunctively: true,
        rules: conditions.map(condition => ({
          column: condition.column.toUpperCase(),
          relation: condition.relation.toUpperCase(),
          condition: condition.condition
        }))
      };
    } else {
      // Default condition if none provided
      input.ruleSet = {
        appliedDisjunctively: true,
        rules: [
          {
            column: "TITLE",
            relation: "CONTAINS",
            condition: title
          }
        ]
      };
    }
  }

  // Add metafields for category and theme
  const metafields: MetafieldInput[] = [];
  
  if (category && category.trim()) {
    metafields.push({
      namespace: "custom",
      key: "category",
      value: category.trim(),
      type: "single_line_text_field"
    });
  }
  
  if (theme && theme.trim()) {
    metafields.push({
      namespace: "custom",
      key: "theme",
      value: theme.trim(),
      type: "single_line_text_field"
    });
  }

  if (metafields.length > 0) {
    input.metafields = metafields;
  }

  console.log("Final GraphQL input:", JSON.stringify(input, null, 2));

  try {
    const response = await admin.graphql(CREATE_COLLECTION, { 
      variables: { input } 
    });
    
    // FIXED: Properly handle the fetch response
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json() as GraphQLResponse;
    console.log("GraphQL response:", JSON.stringify(result, null, 2));

    // FIXED: Check for GraphQL errors first with proper null safety
    if (result.errors && result.errors.length > 0) {
      console.error("GraphQL errors:", result.errors);
      const errorMessages = result.errors.map((error) => error.message).join(", ");
      return {
        errors: [`GraphQL Errors: ${errorMessages}`],
      };
    }

    // FIXED: Check for user errors from Shopify with proper null safety
    const userErrors = result.data?.collectionCreate?.userErrors;
    if (userErrors && userErrors.length > 0) {
      console.error("User errors:", userErrors);
      const userErrorMessages = userErrors
        .map((error) => `${error.field}: ${error.message}`)
        .join(", ");
      return {
        errors: [`Collection creation failed: ${userErrorMessages}`],
      };
    }

    // FIXED: Check for successful collection creation with proper null safety
    const createdCollection = result.data?.collectionCreate?.collection;
    if (createdCollection) {
      console.log("Collection created successfully:", createdCollection);
      return redirect("/app/collection_list");
    }

    return { 
      errors: ["Unknown error occurred while creating collection"] 
    };
    
  } catch (error: any) {
    console.error("Collection creation error:", error);
    return { 
      errors: [`Failed to create collection: ${error.message}`] 
    };
  }
}

// Condition Component - FIXED Box props
function ConditionRow({ 
  condition, 
  index, 
  onUpdate, 
  onRemove 
}: { 
  condition: ConditionRule;
  index: number;
  onUpdate: (index: number, field: string, value: string) => void;
  onRemove: (index: number) => void;
}) {
  const isPriceColumn = condition.column === "variant_price";
  const currentRelationOptions = isPriceColumn ? PRICE_RELATION_OPTIONS : RELATION_OPTIONS;

  return (
    // FIXED: Removed invalid 'border' prop and used proper Box styling
    <Box 
      padding="400" 
      background="bg-surface-secondary" 
      borderRadius="200"
      borderWidth="025"
      borderColor="border-secondary"
    >
      <InlineStack align="space-between" blockAlign="center">
        <Text variant="bodyMd" as="span" fontWeight="semibold">Condition {index + 1}</Text>
        <Button
          icon={DeleteIcon}
          variant="plain"
          tone="critical"
          onClick={() => onRemove(index)}
          accessibilityLabel={`Remove condition ${index + 1}`}
        />
      </InlineStack>
      
      <Box paddingBlockStart="300">
        <FormLayout>
          <FormLayout.Group>
            <Select
              label="Product property"
              options={COLUMN_OPTIONS}
              value={condition.column}
              onChange={(value) => onUpdate(index, "column", value)}
              name={`conditions[${index}][column]`}
            />
            
            <Select
              label="Condition"
              options={currentRelationOptions}
              value={condition.relation}
              onChange={(value) => onUpdate(index, "relation", value)}
              name={`conditions[${index}][relation]`}
            />
            
            <TextField
              label={isPriceColumn ? "Amount" : "Value"}
              value={condition.condition}
              onChange={(value) => onUpdate(index, "condition", value)}
              autoComplete="off"
              prefix={isPriceColumn ? "$" : undefined}
              type={isPriceColumn ? "number" : "text"}
              name={`conditions[${index}][condition]`}
              helpText={isPriceColumn ? "Enter price amount" : "Enter condition value"}
            />
          </FormLayout.Group>
        </FormLayout>
      </Box>
    </Box>
  );
}

// React component
export default function AddCollection() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [collectionType, setCollectionType] = useState<string[]>(["MANUAL"]);
  const [category, setCategory] = useState("");
  const [theme, setTheme] = useState("");
  const [conditions, setConditions] = useState<ConditionRule[]>([
    { column: "tag", relation: "equals", condition: "" }
  ]);
  const actionData = useActionData() as { errors?: string[] } | undefined;

  const handleAddCondition = () => {
    setConditions([
      ...conditions,
      { column: "tag", relation: "equals", condition: "" }
    ]);
  };

  const handleUpdateCondition = (index: number, field: string, value: string) => {
    const updatedConditions = [...conditions];
    updatedConditions[index] = {
      ...updatedConditions[index],
      [field]: value
    };
    setConditions(updatedConditions);
  };

  const handleRemoveCondition = (index: number) => {
    if (conditions.length > 1) {
      const updatedConditions = conditions.filter((_, i) => i !== index);
      setConditions(updatedConditions);
    }
  };

  return (
    <Page
      title="Add Collection"
      backAction={{
        content: 'Collections',
        url: '/app/collection_list',
      }}
    >
      <Card>
        <Box padding="400">
          <Form method="post">
            <BlockStack gap="400">
              {/* Display errors from action */}
              {actionData?.errors && actionData.errors.length > 0 && (
                <Banner tone="critical">
                  <BlockStack gap="200">
                    {actionData.errors.map((error, index) => (
                      <Text key={index} as="p" variant="bodyMd">
                        {error}
                      </Text>
                    ))}
                  </BlockStack>
                </Banner>
              )}

              <FormLayout>
                <TextField
                  label="Collection Title"
                  name="title"
                  value={title}
                  onChange={setTitle}
                  autoComplete="off"
                  requiredIndicator
                  helpText="Enter a name for your collection"
                />
                
                <TextField
                  label="Description"
                  name="description"
                  value={description}
                  onChange={setDescription}
                  autoComplete="off"
                  multiline={4}
                  helpText="Optional description for your collection"
                />

                <TextField
                  label="Category"
                  name="category"
                  value={category}
                  onChange={setCategory}
                  autoComplete="off"
                  helpText="e.g., Clothing, Electronics, Home Decor"
                />

                <TextField
                  label="Theme"
                  name="theme"
                  value={theme}
                  onChange={setTheme}
                  autoComplete="off"
                  helpText="e.g., Summer, Winter, Holiday, Minimalist"
                />

                <ChoiceList
                  title="Collection Type"
                  choices={[
                    { label: "Manual Collection", value: "MANUAL" },
                    { label: "Automated (Smart) Collection", value: "SMART" },
                  ]}
                  selected={collectionType}
                  onChange={setCollectionType}
                  name="collectionType"
                />

                {/* Smart Collection Conditions */}
                {collectionType[0] === "SMART" && (
                  <Box paddingBlockStart="400">
                    <Card>
                      <Box padding="400">
                        <BlockStack gap="400">
                          <Text variant="headingMd" as="h3">Collection Conditions</Text>
                          <Text variant="bodyMd" as="p">
                            Products that match the conditions below will automatically be added to this collection.
                          </Text>
                          
                          <BlockStack gap="300">
                            {conditions.map((condition, index) => (
                              <ConditionRow
                                key={index}
                                condition={condition}
                                index={index}
                                onUpdate={handleUpdateCondition}
                                onRemove={handleRemoveCondition}
                              />
                            ))}
                          </BlockStack>

                          <ButtonGroup>
                            <Button onClick={handleAddCondition} variant="plain">
                              + Add another condition
                            </Button>
                          </ButtonGroup>
                        </BlockStack>
                      </Box>
                    </Card>
                  </Box>
                )}

                <Box paddingBlockStart="400">
                  <Button submit variant="primary">
                    Create Collection
                  </Button>
                </Box>
              </FormLayout>
            </BlockStack>
          </Form>
        </Box>
      </Card>
    </Page>
  );
}