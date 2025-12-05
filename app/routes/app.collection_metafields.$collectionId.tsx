// app/routes/app.collection_metafields.$collectionId.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useNavigate, useFetcher } from "react-router";
import { 
  Page, 
  Card, 
  Layout, 
  TextField, 
  Button, 
  BlockStack, 
  InlineStack,
  Banner,
  Text,
  Badge
} from "@shopify/polaris";
import { useState, useMemo } from "react";
import { authenticate } from "../shopify.server";

const GET_COLLECTION_QUERY = `#graphql
  query getCollection($id: ID!) {
    collection(id: $id) {
      id
      title
      metafields(first: 50) {
        edges {
          node {
            id
            namespace
            key
            value
            type
          }
        }
      }
    }
  }
`;

const GET_METAFIELD_DEFINITIONS_QUERY = `#graphql
  query {
    metafieldDefinitions(first: 100, ownerType: COLLECTION) {
      edges {
        node {
          id
          name
          namespace
          key
          type {
            name
          }
        }
      }
    }
  }
`;

// Create or update metafield
const METAFIELD_SET_MUTATION = `#graphql
  mutation metafieldSet($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        value
        type
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// Delete metafield
const METAFIELD_DELETE_MUTATION = `#graphql
  mutation metafieldDelete($id: ID!) {
    metafieldDelete(id: $id) {
      deletedId
      userErrors {
        field
        message
      }
    }
  }
`;

interface MetafieldDefinition {
  id: string;
  name: string;
  namespace: string;
  key: string;
  type: {
    name: string;
  };
}

interface Metafield {
  id: string;
  namespace: string;
  key: string;
  value: string;
  type: string;
}

interface Collection {
  id: string;
  title: string;
  metafields?: {
    edges: Array<{ node: Metafield }>;
  };
}

interface LoaderData {
  collection: Collection;
  metafieldDefinitions: MetafieldDefinition[];
}

export async function loader({ params, request }: LoaderFunctionArgs): Promise<LoaderData> {
  const { admin } = await authenticate.admin(request);
  const { collectionId } = params;
  
  if (!collectionId) {
    throw new Error("Collection ID is required");
  }
  
  // Get collection with its metafields
  const collectionResponse = await admin.graphql(GET_COLLECTION_QUERY, {
    variables: {
      id: `gid://shopify/Collection/${collectionId}`,
    },
  });
  
  const collectionJson = await collectionResponse.json();
  
  // Get all collection metafield definitions
  const definitionsResponse = await admin.graphql(GET_METAFIELD_DEFINITIONS_QUERY);
  const definitionsJson = await definitionsResponse.json();
  
  const metafieldDefinitions = definitionsJson.data.metafieldDefinitions.edges.map((edge: any) => edge.node);
  
  return {
    collection: collectionJson.data.collection,
    metafieldDefinitions,
  };
}

export async function action({ request, params }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const { collectionId } = params;
  const formData = await request.formData();
  
  if (!collectionId) {
    throw new Error("Collection ID is required");
  }
  
  const actionType = formData.get("actionType");
  
  try {
    if (actionType === "save") {
      const namespace = formData.get("namespace") as string;
      const key = formData.get("key") as string;
      const value = formData.get("value") as string;
      const type = formData.get("type") as string;
      
      // Use metafieldsSet for both creating and updating
      const response = await admin.graphql(METAFIELD_SET_MUTATION, {
        variables: {
          metafields: [
            {
              namespace,
              key,
              value,
              type,
              ownerId: `gid://shopify/Collection/${collectionId}`,
            },
          ],
        },
      });
      
      const responseJson = await response.json();
      
      if (responseJson.data.metafieldsSet?.userErrors?.length > 0) {
        return {
          error: responseJson.data.metafieldsSet.userErrors[0].message,
        };
      }
    } else if (actionType === "delete") {
      const metafieldId = formData.get("metafieldId") as string;
      
      const response = await admin.graphql(METAFIELD_DELETE_MUTATION, {
        variables: {
          id: metafieldId,
        },
      });
      
      const responseJson = await response.json();
      
      if (responseJson.data.metafieldDelete.userErrors.length > 0) {
        return {
          error: responseJson.data.metafieldDelete.userErrors[0].message,
        };
      }
    }
  } catch (error) {
    console.error("Action error:", error);
    return {
      error: error instanceof Error ? error.message : "An unknown error occurred",
    };
  }
  
  return { success: true };
}

export default function CollectionMetafields() {
  const { collection, metafieldDefinitions } = useLoaderData() as LoaderData;
  const navigate = useNavigate();
  const fetcher = useFetcher();
  
  const [editingValues, setEditingValues] = useState<Record<string, string>>({});
  
  // Get existing metafields for this collection
  const existingMetafields = collection.metafields?.edges?.map((edge: any) => edge.node) || [];
  
  // Create a map of existing metafields by namespace.key for easy lookup
  const existingMetafieldsMap = useMemo(() => {
    const map: Record<string, Metafield> = {};
    existingMetafields.forEach(metafield => {
      const key = `${metafield.namespace}.${metafield.key}`;
      map[key] = metafield;
    });
    return map;
  }, [existingMetafields]);

  const handleBackToCollections = () => {
    navigate("/app/collection_select");
  };

  const handleValueChange = (definitionKey: string, value: string) => {
    setEditingValues(prev => ({
      ...prev,
      [definitionKey]: value
    }));
  };

  const handleSaveSubmit = (definition: MetafieldDefinition) => {
    const definitionKey = `${definition.namespace}.${definition.key}`;
    let currentValue = editingValues[definitionKey] ?? existingMetafieldsMap[definitionKey]?.value ?? "";
    
    // For list types, try to parse comma-separated values into JSON array
    if (definition.type.name.startsWith('list.') && currentValue.trim()) {
      try {
        // If it's already valid JSON, use it as is
        JSON.parse(currentValue);
      } catch {
        // If it's comma-separated, convert to JSON array
        const items = currentValue.split(',').map(item => item.trim()).filter(item => item);
        if (items.length > 0) {
          currentValue = JSON.stringify(items);
        }
      }
    }
    
    fetcher.submit(
      {
        actionType: "save",
        namespace: definition.namespace,
        key: definition.key,
        value: currentValue,
        type: definition.type.name
      },
      { method: "post" }
    );
  };

  const handleDeleteSubmit = (definition: MetafieldDefinition) => {
    const definitionKey = `${definition.namespace}.${definition.key}`;
    const existingMetafield = existingMetafieldsMap[definitionKey];
    
    if (existingMetafield?.id) {
      fetcher.submit(
        {
          actionType: "delete",
          metafieldId: existingMetafield.id
        },
        { method: "post" }
      );
    }
  };

  // Format existing list values for display
  const getDisplayValue = (definition: MetafieldDefinition) => {
    const definitionKey = `${definition.namespace}.${definition.key}`;
    const existingValue = existingMetafieldsMap[definitionKey]?.value;
    
    if (editingValues[definitionKey] !== undefined) {
      return editingValues[definitionKey];
    }
    
    // For list types, format JSON array for display
    if (definition.type.name.startsWith('list.') && existingValue) {
      try {
        const parsed = JSON.parse(existingValue);
        if (Array.isArray(parsed)) {
          return parsed.join(', ');
        }
      } catch {
        // If not valid JSON, return as is
      }
    }
    
    return existingValue ?? "";
  };

  // Get action data from fetcher
  const actionData = fetcher.data as { error?: string; success?: boolean } | undefined;

  return (
    <Page
      title={`Metafields for ${collection.title}`}
      backAction={{
        content: 'Back to Collections',
        onAction: handleBackToCollections
      }}
    >
      <Layout>
        {actionData?.error && (
          <Layout.Section>
            <Banner tone="critical">{actionData.error}</Banner>
          </Layout.Section>
        )}

        {actionData?.success && fetcher.state === "idle" && (
          <Layout.Section>
            <Banner tone="success">
              Operation completed successfully.
            </Banner>
          </Layout.Section>
        )}
        
        {/* Collection Metafields Section */}
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <Text variant="headingMd" as="h2">
                Collection Metafields - {collection.title}
              </Text>
              <Text as="p" tone="subdued">
                Manage all collection metafields. Edit values and click Save to update in Shopify admin.
              </Text>
              
              {metafieldDefinitions.length === 0 ? (
                <Card>
                  <div style={{ padding: '40px', textAlign: 'center' }}>
                    <BlockStack gap="300">
                      <Text as="p" tone="subdued">
                        No metafield definitions found.
                      </Text>
                      <Text as="p" tone="subdued">
                        Create metafield definitions in Shopify admin first.
                      </Text>
                    </BlockStack>
                  </div>
                </Card>
              ) : (
                <BlockStack gap="400">
                  {metafieldDefinitions.map((definition: MetafieldDefinition) => {
                    const definitionKey = `${definition.namespace}.${definition.key}`;
                    const existingMetafield = existingMetafieldsMap[definitionKey];
                    const currentValue = getDisplayValue(definition);
                    const hasExistingValue = !!existingMetafield;
                    const isListType = definition.type.name.startsWith('list.');
                    
                    return (
                      <Card key={definition.id}>
                        <div style={{ padding: '16px' }}>
                          <BlockStack gap="300">
                            <InlineStack gap="200" align="space-between">
                              <BlockStack gap="100">
                                <Text variant="headingSm" as="h3">
                                  {definition.namespace}.{definition.key}
                                </Text>
                                <Text as="p" tone="subdued">
                                  {definition.name}
                                </Text>
                              </BlockStack>
                              <Badge tone={hasExistingValue ? "success" : "warning"}>
                                {hasExistingValue 
                                  ? definition.type.name.replace(/_/g, ' ')
                                  : `${definition.type.name.replace(/_/g, ' ')} (No value)`
                                }
                              </Badge>
                            </InlineStack>
                            
                            <TextField
                              label="Value"
                              value={currentValue}
                              onChange={(value) => handleValueChange(definitionKey, value)}
                              multiline={definition.type.name.includes("multi_line") || isListType}
                              autoComplete="off"
                              helpText={
                                isListType 
                                  ? "Enter values as comma-separated list (e.g., waterproof, gps) or JSON array"
                                  : hasExistingValue 
                                    ? "Edit the value and click Save to update in Shopify" 
                                    : "Add a value and click Save to create this metafield"
                              }
                            />
                            
                            <InlineStack gap="200">
                              <Button 
                                onClick={() => handleSaveSubmit(definition)}
                                loading={fetcher.state === "submitting"}
                                variant="primary"
                              >
                                Save
                              </Button>
                              {hasExistingValue && (
                                <Button 
                                  onClick={() => handleDeleteSubmit(definition)}
                                  tone="critical"
                                  loading={fetcher.state === "submitting"}
                                >
                                  Delete
                                </Button>
                              )}
                            </InlineStack>
                          </BlockStack>
                        </div>
                      </Card>
                    );
                  })}
                </BlockStack>
              )}
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}