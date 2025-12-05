// app/routes/app.collection_list.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, Form, useNavigate, useSearchParams, useNavigation, redirect } from "react-router";
import {
  Page,
  Layout,
  Card,
  IndexTable,
  Text,
  Box,
  Badge,
  InlineStack,
  Button,
  Pagination,
  Modal,
  FormLayout,
  TextField,
  ChoiceList,
  Select,
  Banner,
  BlockStack,
  ButtonGroup,
  ResourceList,
  Thumbnail,
  Divider,
} from "@shopify/polaris";
import { DeleteIcon, EditIcon, ViewIcon } from "@shopify/polaris-icons";
import { useState, useMemo, useEffect } from "react";
import { authenticate } from "../shopify.server";

// GraphQL queries (unchanged)
const COLLECTIONS_QUERY = `
query Collections($first: Int!, $after: String) {
  collections(first: $first, after: $after) {
    edges {
      cursor
      node {
        id
        title
        description
        handle
        updatedAt
        ruleSet {
          appliedDisjunctively
          rules {
            column
            relation
            condition
          }
        }
        metafields(first: 10) {
          edges {
            node {
              namespace
              key
              value
            }
          }
        }
      }
    }
    pageInfo {
      hasNextPage
      hasPreviousPage
      endCursor
      startCursor
    }
  }
}
`;

const COLLECTION_DETAILS_QUERY = `
query CollectionDetails($id: ID!) {
  collection(id: $id) {
    id
    title
    description
    descriptionHtml
    handle
    ruleSet {
      appliedDisjunctively
      rules {
        column
        relation
        condition
      }
    }
    metafields(first: 10) {
      edges {
        node {
          namespace
          key
          value
        }
      }
    }
    products(first: 10) {
      edges {
        node {
          id
          title
          handle
          featuredImage {
            url
            altText
          }
          vendor
          productType
          priceRangeV2 {
            minVariantPrice {
              amount
              currencyCode
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
      }
    }
  }
}
`;

const UPDATE_COLLECTION_MUTATION = `
mutation collectionUpdate($input: CollectionInput!) {
  collectionUpdate(input: $input) {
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

const DELETE_COLLECTION_MUTATION = `
mutation collectionDelete($id: ID!) {
  collectionDelete(input: {id: $id}) {
    deletedCollectionId
    userErrors { field message }
  }
}
`;

// Types (unchanged)
interface MetafieldNode { 
  namespace: string; 
  key: string; 
  value: string; 
}

interface CollectionNode {
  id: string;
  title: string;
  description: string | null;
  descriptionHtml?: string;
  handle: string;
  updatedAt: string;
  ruleSet?: {
    appliedDisjunctively: boolean;
    rules: ConditionRule[];
  };
  metafields: { edges: { node: MetafieldNode }[] };
  products?: {
    edges: {
      node: {
        id: string;
        title: string;
        handle: string;
        featuredImage?: {
          url: string;
          altText: string;
        };
        vendor: string;
        productType: string;
        priceRangeV2: {
          minVariantPrice: {
            amount: string;
            currencyCode: string;
          };
        };
      };
    }[];
    pageInfo: {
      hasNextPage: boolean;
      hasPreviousPage: boolean;
    };
  };
}

interface CollectionEdge { 
  cursor: string; 
  node: CollectionNode; 
}

interface PageInfo { 
  hasNextPage: boolean; 
  hasPreviousPage: boolean; 
  endCursor: string | null; 
  startCursor: string | null; 
}

interface LoaderData { 
  edges: CollectionEdge[]; 
  pageInfo: PageInfo;
  shop: string;
}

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
  id: string;
  title: string;
  descriptionHtml?: string;
  ruleSet?: {
    appliedDisjunctively: boolean;
    rules: ConditionRule[];
  };
  metafields?: MetafieldInput[];
}

interface CollectionDetailsResponse {
  collection?: CollectionNode;
  errors?: Array<{ message: string }>;
}

// GraphQL Response Types
interface GraphQLError {
  message: string;
}

interface GraphQLResponse<T = any> {
  data?: T;
  errors?: GraphQLError[];
}

// Available options for conditions (unchanged)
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

// Type-safe fetch wrapper function outside component
async function safeFetch<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, options);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || 'Request failed');
  }
  const text = await response.text();
  return JSON.parse(text) as T;
}

// Updated Loader with shop domain
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const after = url.searchParams.get("after");
  const first = 25;

  const response = await admin.graphql(COLLECTIONS_QUERY, { variables: { first, after } });
  if (!response.ok) throw new Response(`GraphQL Error: ${response.statusText}`, { status: response.status });
  const result = await response.json();
  if (!result.data) throw new Response("No data received from Shopify", { status: 500 });

  const { edges, pageInfo } = result.data.collections;
  return { 
    edges, 
    pageInfo,
    shop: session.shop
  };
}

// Action: Update or Delete Collection
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType") as string;
  
  if (actionType === "delete") {
    const collectionId = formData.get("collectionId") as string;
    if (!collectionId) throw new Response("Missing collection ID", { status: 400 });

    const response = await admin.graphql(DELETE_COLLECTION_MUTATION, { variables: { id: collectionId } });
    if (!response.ok) throw new Response(`Delete failed: ${response.statusText}`, { status: response.status });

    const result = await response.json();
    if (result.data?.collectionDelete.userErrors?.length) {
      const userErrors = result.data.collectionDelete.userErrors.map((e: any) => e.message).join(", ");
      throw new Response(`Delete failed: ${userErrors}`, { status: 400 });
    }

    return redirect("/app/collection_list");
  } else if (actionType === "update") {
    const collectionId = formData.get("collectionId") as string;
    const title = formData.get("title") as string;
    const description = formData.get("description") as string;
    const collectionType = formData.get("collectionType") as string;
    const category = formData.get("category") as string;
    const theme = formData.get("theme") as string;

    if (!title || !collectionId) {
      return {
        errors: ["Title and collection ID are required"],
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

    const input: any = {
      id: collectionId,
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

    try {
      const response = await admin.graphql(UPDATE_COLLECTION_MUTATION, { 
        variables: { input } 
      });
      
      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
      }
      
      const result: GraphQLResponse = await response.json();
      
      // Fixed error handling with proper typing
      if (result.errors && result.errors.length > 0) {
        const errorMessages = result.errors.map((error: GraphQLError) => error.message).join(", ");
        return {
          errors: [`GraphQL Errors: ${errorMessages}`],
        };
      }

      const userErrors = result.data?.collectionUpdate?.userErrors;
      if (userErrors && userErrors.length > 0) {
        const userErrorMessages = userErrors
          .map((error: any) => `${error.field}: ${error.message}`)
          .join(", ");
        return {
          errors: [`Collection update failed: ${userErrorMessages}`],
        };
      }

      const updatedCollection = result.data?.collectionUpdate?.collection;
      if (updatedCollection) {
        return redirect("/app/collection_list");
      }

      return { 
        errors: ["Unknown error occurred while updating collection"] 
      };
      
    } catch (error: any) {
      return { 
        errors: [`Failed to update collection: ${error.message}`] 
      };
    }
  }

  return redirect("/app/collection_list");
}

// Condition Component for Edit Form (unchanged)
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
    <Box 
      padding="400" 
      background="bg-surface-secondary" 
      borderRadius="200"
      borderWidth="025"
      borderColor="border-secondary"
    >
      <InlineStack align="space-between" blockAlign="center">
        <Text as="span" variant="bodyMd" fontWeight="semibold">Condition {index + 1}</Text>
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

// Component
export default function CollectionListPage() {
  const { edges, pageInfo, shop } = useLoaderData() as LoaderData;
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigation = useNavigation();
  const isDeleting = navigation.state !== "idle";
  
  // State for modals
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedCollection, setSelectedCollection] = useState<CollectionNode | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  
  // Edit form state
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [collectionType, setCollectionType] = useState<string>("MANUAL");
  const [category, setCategory] = useState("");
  const [theme, setTheme] = useState("");
  const [conditions, setConditions] = useState<ConditionRule[]>([
    { column: "tag", relation: "equals", condition: "" }
  ]);
  const [editErrors, setEditErrors] = useState<string[] | undefined>(undefined);

  // Set session storage on component mount
  useEffect(() => {
    // Store shop info in session storage for use across the app
    if (shop) {
      sessionStorage.setItem('shop', shop);
    }
  }, [shop]);

  // Function to fetch collection details using admin GraphQL client
  const fetchCollectionDetails = async (collectionId: string) => {
    setIsLoadingDetails(true);
    setDetailsError(null);
    
    try {
      // Type-safe fetch with explicit typing
      const data = await safeFetch<CollectionDetailsResponse>(`/app/collection_details`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ collectionId }),
      });
      
      // Check for errors in the response
      if (data.errors && Array.isArray(data.errors) && data.errors.length > 0) {
        const errorMessage = data.errors.map(e => e.message).join(", ");
        throw new Error(errorMessage);
      }
      
      // Set the collection if it exists
      if (data.collection) {
        setSelectedCollection(data.collection);
      } else {
        throw new Error("Collection not found in response");
      }
    } catch (error: any) {
      console.error("Error fetching collection details:", error);
      setDetailsError(error.message || "Failed to load collection details");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  // Function to open view modal
  const openViewModal = (collectionId: string) => {
    fetchCollectionDetails(collectionId);
    setViewModalOpen(true);
  };

  // Function to open edit modal
  const openEditModal = (collection: CollectionNode) => {
    setSelectedCollection(collection);
    setTitle(collection.title);
    setDescription(collection.description || "");
    
    // Get category and theme from metafields
    const categoryMetafield = collection.metafields.edges.find(
      m => m.node.key === "category"
    )?.node.value;
    const themeMetafield = collection.metafields.edges.find(
      m => m.node.key === "theme"
    )?.node.value;
    
    setCategory(categoryMetafield || "");
    setTheme(themeMetafield || "");
    
    // Determine collection type and set conditions
    if (collection.ruleSet && collection.ruleSet.rules.length > 0) {
      setCollectionType("SMART");
      setConditions(
        collection.ruleSet.rules.map(rule => ({
          column: rule.column.toLowerCase(),
          relation: rule.relation.toLowerCase(),
          condition: rule.condition
        }))
      );
    } else {
      setCollectionType("MANUAL");
      setConditions([{ column: "tag", relation: "equals", condition: "" }]);
    }
    
    setEditModalOpen(true);
  };

  // Functions to handle conditions in edit form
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

  // Handle form submission with proper session management
  const handleFormSubmit = async () => {
    const formData = new FormData();
    formData.append("actionType", "update");
    formData.append("collectionId", selectedCollection?.id || "");
    formData.append("title", title);
    formData.append("description", description);
    formData.append("collectionType", collectionType);
    formData.append("category", category);
    formData.append("theme", theme);
    
    // Add conditions to form data
    conditions.forEach((condition, index) => {
      formData.append(`conditions[${index}][column]`, condition.column);
      formData.append(`conditions[${index}][relation]`, condition.relation);
      formData.append(`conditions[${index}][condition]`, condition.condition);
    });
    
    try {
      const response = await fetch("/app/collection_list", {
        method: "POST",
        body: formData,
      });
      
      if (response.ok) {
        setEditModalOpen(false);
        // Use navigate instead of window.location to maintain session
        navigate("/app/collection_list");
      } else {
        const data = await response.json();
        setEditErrors(data.errors || ["Failed to update collection"]);
      }
    } catch (error) {
      console.error("Error updating collection:", error);
      setEditErrors(["Failed to update collection"]);
    }
  };

  const rows = useMemo(() => edges.map(({ node }, index) => {
    const category = node.metafields.edges.find(m => m.node.key === "category")?.node.value ?? "—";
    const theme = node.metafields.edges.find(m => m.node.key === "theme")?.node.value ?? "—";
    const isSmartCollection = node.ruleSet && node.ruleSet.rules.length > 0;

    return (
      <IndexTable.Row id={node.id} key={node.id} position={index}>
        <IndexTable.Cell>
          <Text as="span" variant="bodyMd" fontWeight="semibold">{node.title}</Text>
          <br />
          <Text as="span" tone="subdued" variant="bodySm">{node.handle}</Text>
        </IndexTable.Cell>
        <IndexTable.Cell>{node.description ?? "—"}</IndexTable.Cell>
        <IndexTable.Cell>{category}</IndexTable.Cell>
        <IndexTable.Cell>{theme}</IndexTable.Cell>
        <IndexTable.Cell>
          <Badge tone={isSmartCollection ? "info" : "success"}>
            {isSmartCollection ? "Smart" : "Manual"}
          </Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <Badge>{new Date(node.updatedAt).toLocaleDateString()}</Badge>
        </IndexTable.Cell>
        <IndexTable.Cell>
          <InlineStack gap="200">
            <Button 
              size="slim" 
              variant="plain" 
              onClick={() => openViewModal(node.id)}
              icon={ViewIcon}
            >
              View
            </Button>
            <Button 
              size="slim" 
              variant="plain" 
              onClick={() => openEditModal(node)}
              icon={EditIcon}
            >
              Edit
            </Button>
            <Form method="post">
              <input type="hidden" name="actionType" value="delete" />
              <input type="hidden" name="collectionId" value={node.id} />
              <Button size="slim" tone="critical" submit disabled={isDeleting} icon={DeleteIcon}>
                Delete
              </Button>
            </Form>
          </InlineStack>
        </IndexTable.Cell>
      </IndexTable.Row>
    );
  }), [edges, isDeleting, shop]);

  const goNext = () => {
    if (pageInfo.hasNextPage && pageInfo.endCursor) {
      const params = new URLSearchParams(searchParams.toString());
      params.set("after", pageInfo.endCursor);
      setSearchParams(params);
    }
  };
  const goPrev = () => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("after");
    setSearchParams(params);
  };

  const isFirstPage = !searchParams.get("after");

  return (
    <Page 
      title="Collections" 
      primaryAction={{
        content: 'Back to Dashboard',
        onAction: () => navigate("/app/dash"),
      }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            {edges.length === 0 ? (
              <Box padding="400">
                <Text as="p" tone="subdued">No collections found.</Text>
                <Box paddingBlockStart="200">
                  <Button onClick={() => navigate("/app/dash")} variant="primary">Back to Dashboard</Button>
                </Box>
              </Box>
            ) : (
              <>
                <IndexTable
                  resourceName={{ singular: "collection", plural: "collections" }}
                  itemCount={edges.length}
                  selectable={false}
                  headings={[
                    { title: "Title & Handle" },
                    { title: "Description" },
                    { title: "Category" },
                    { title: "Theme" },
                    { title: "Type" },
                    { title: "Updated At" },
                    { title: "Actions" },
                  ]}
                >
                  {rows}
                </IndexTable>

                <Box paddingInline="400" paddingBlock="300">
                  <InlineStack align="space-between">
                    <Text as="span" tone="subdued" variant="bodySm">
                      Showing {edges.length} items
                    </Text>
                    <Pagination
                      hasPrevious={!isFirstPage}
                      hasNext={pageInfo.hasNextPage}
                      onPrevious={goPrev}
                      onNext={goNext}
                    />
                  </InlineStack>
                </Box>
              </>
            )}
          </Card>
        </Layout.Section>
      </Layout>

      {/* View Collection Modal */}
      <Modal
        open={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setSelectedCollection(null);
          setDetailsError(null);
        }}
        title={selectedCollection?.title || "Collection Details"}
        size="large"
      >
        <Modal.Section>
          {isLoadingDetails ? (
            <Box padding="400">
              <Text as="p">Loading collection details...</Text>
            </Box>
          ) : detailsError ? (
            <Box padding="400">
              <Banner tone="critical">
                <Text as="p">{detailsError}</Text>
              </Banner>
            </Box>
          ) : selectedCollection ? (
            <BlockStack gap="400">
              <Box>
                <Text as="h3" variant="headingMd">Basic Information</Text>
                <Box paddingBlockStart="200">
                  <BlockStack gap="200">
                    <Text as="p"><strong>Handle:</strong> {selectedCollection.handle}</Text>
                    <Text as="p"><strong>Description:</strong> {selectedCollection.description || "No description"}</Text>
                    <Text as="p"><strong>Category:</strong> {selectedCollection.metafields.edges.find(m => m.node.key === "category")?.node.value || "—"}</Text>
                    <Text as="p"><strong>Theme:</strong> {selectedCollection.metafields.edges.find(m => m.node.key === "theme")?.node.value || "—"}</Text>
                    <Text as="p"><strong>Type:</strong> {selectedCollection.ruleSet ? "Smart Collection" : "Manual Collection"}</Text>
                  </BlockStack>
                </Box>
              </Box>
              
              {selectedCollection.ruleSet && (
                <Box>
                  <Text as="h3" variant="headingMd">Collection Conditions</Text>
                  <Box paddingBlockStart="200">
                    <BlockStack gap="200">
                      {selectedCollection.ruleSet.rules.map((rule, index) => (
                        <Text as="p" key={index}>
                          {rule.column} {rule.relation} "{rule.condition}"
                        </Text>
                      ))}
                    </BlockStack>
                  </Box>
                </Box>
              )}
              
              {selectedCollection.products && (
                <Box>
                  <Text as="h3" variant="headingMd">Products in this Collection</Text>
                  <Box paddingBlockStart="200">
                    <ResourceList
                      resourceName={{ singular: "product", plural: "products" }}
                      items={selectedCollection.products.edges.map(edge => edge.node)}
                      renderItem={(item) => (
                        <ResourceList.Item
                          id={item.id}
                          accessibilityLabel={`View details for ${item.title}`}
                          onClick={() => {}}
                        >
                          <InlineStack align="space-between" blockAlign="center">
                            <InlineStack gap="300" blockAlign="center">
                              {item.featuredImage && (
                                <Thumbnail
                                  source={item.featuredImage.url}
                                  alt={item.featuredImage.altText || ""}
                                  size="small"
                                />
                              )}
                              <BlockStack>
                                <Text as="span" variant="bodySm" fontWeight="semibold">
                                  {item.title}
                                </Text>
                                <Text as="span" variant="bodySm" tone="subdued">
                                  {item.vendor} • {item.productType}
                                </Text>
                              </BlockStack>
                            </InlineStack>
                            <Text as="span" variant="bodySm" fontWeight="medium">
                              {item.priceRangeV2.minVariantPrice.currencyCode} {item.priceRangeV2.minVariantPrice.amount}
                            </Text>
                          </InlineStack>
                        </ResourceList.Item>
                      )}
                    />
                  </Box>
                </Box>
              )}
            </BlockStack>
          ) : (
            <Box padding="400">
              <Text as="p">No collection selected.</Text>
            </Box>
          )}
        </Modal.Section>
      </Modal>

      {/* Edit Collection Modal */}
      <Modal
        open={editModalOpen}
        onClose={() => {
          setEditModalOpen(false);
          setEditErrors(undefined);
        }}
        title="Edit Collection"
        size="large"
        primaryAction={{
          content: "Save",
          onAction: handleFormSubmit,
          loading: navigation.state !== "idle",
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setEditModalOpen(false),
          },
        ]}
      >
        <Modal.Section>
          <Form 
            id="edit-collection-form"
            method="post"
            onSubmit={(e) => {
              e.preventDefault();
              handleFormSubmit();
            }}
          >
            <input type="hidden" name="actionType" value="update" />
            <input type="hidden" name="collectionId" value={selectedCollection?.id || ""} />
            
            <FormLayout>
              {editErrors && editErrors.length > 0 && (
                <Banner tone="critical">
                  <BlockStack gap="200">
                    {editErrors.map((error, index) => (
                      <Text as="p" key={index} variant="bodyMd">
                        {error}
                      </Text>
                    ))}
                  </BlockStack>
                </Banner>
              )}
              
              <TextField
                label="Collection Title"
                name="title"
                value={title}
                onChange={setTitle}
                autoComplete="off"
                requiredIndicator
              />
              
              <TextField
                label="Description"
                name="description"
                value={description}
                onChange={setDescription}
                autoComplete="off"
                multiline={4}
              />

              <TextField
                label="Category"
                name="category"
                value={category}
                onChange={setCategory}
                autoComplete="off"
              />

              <TextField
                label="Theme"
                name="theme"
                value={theme}
                onChange={setTheme}
                autoComplete="off"
              />

              <ChoiceList
                title="Collection Type"
                choices={[
                  { label: "Manual Collection", value: "MANUAL" },
                  { label: "Automated (Smart) Collection", value: "SMART" },
                ]}
                selected={[collectionType]}
                onChange={(value) => setCollectionType(value[0])}
                name="collectionType"
              />

              {collectionType === "SMART" && (
                <Box paddingBlockStart="400">
                  <Card>
                    <Box padding="400">
                      <BlockStack gap="400">
                        <Text as="h3" variant="headingMd">Collection Conditions</Text>
                        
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
            </FormLayout>
          </Form>
        </Modal.Section>
      </Modal>
    </Page>
  );
}