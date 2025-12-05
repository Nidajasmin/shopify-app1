// app/routes/app.collection_metafield_list.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useNavigate, useFetcher } from "react-router";
import { 
  Page, Card, Layout, Button, IndexTable, TextField, Select, FormLayout, 
  Modal, BlockStack, Text, Badge, InlineStack, ActionList, Popover 
} from "@shopify/polaris";
import { useState, useCallback, useEffect } from "react";
import { authenticate } from "../shopify.server";

interface MetafieldDefinition {
  id: string;
  name: string;
  namespace: string;
  key: string;
  type: { name: string };
  description?: string;
  ownerType: string;
}

interface LoaderData {
  metafieldDefinitions: MetafieldDefinition[];
  shop: string;
}

// Updated Loader with shop domain
export async function loader({ request }: LoaderFunctionArgs): Promise<LoaderData> {
  const { admin, session } = await authenticate.admin(request);
  try {
    const response = await admin.graphql(`
      query {
        metafieldDefinitions(first: 50, ownerType: COLLECTION) {
          edges {
            node {
              id
              name
              namespace
              key
              type { name }
              description
              ownerType
            }
          }
        }
      }
    `);
    const data = await response.json() as any;
    const definitions = data.data.metafieldDefinitions.edges.map((edge: any) => edge.node);
    return { 
      metafieldDefinitions: definitions,
      shop: session.shop
    };
  } catch (error) {
    console.error("Error fetching collection metafield definitions:", error);
    return { 
      metafieldDefinitions: [],
      shop: session.shop 
    };
  }
}

// Action: create, delete (removed edit functionality)
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const actionType = formData.get("actionType") as string;
  const name = formData.get("name") as string;
  const namespace = formData.get("namespace") as string;
  const key = formData.get("key") as string;
  const type = formData.get("type") as string;
  const description = formData.get("description") as string;
  const definitionId = formData.get("definitionId") as string;

  try {
    if (actionType === "delete") {
      const response = await admin.graphql(`
        mutation DeleteMetafieldDefinition($id: ID!) {
          metafieldDefinitionDelete(id: $id) {
            deletedDefinitionId
            userErrors { field message code }
          }
        }
      `, { variables: { id: definitionId } });
      const result = await response.json() as any;
      if (result.data.metafieldDefinitionDelete.userErrors.length > 0) {
        return { success: false, errors: result.data.metafieldDefinitionDelete.userErrors };
      }
      return { success: true, action: "delete" };
    } 
    else {
      // Create new metafield definition
      const response = await admin.graphql(`
        mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
          metafieldDefinitionCreate(definition: $definition) {
            createdDefinition { id name namespace key type { name } description ownerType }
            userErrors { field message code }
          }
        }
      `, { variables: { definition: { name, namespace, key, type, description, ownerType: "COLLECTION" } } });
      const result = await response.json() as any;
      if (result.data.metafieldDefinitionCreate.userErrors.length > 0) {
        return { success: false, errors: result.data.metafieldDefinitionCreate.userErrors };
      }
      return { success: true, action: "create", definition: result.data.metafieldDefinitionCreate.createdDefinition };
    }
  } catch (error) {
    console.error("Error in metafield action:", error);
    return { success: false, errors: [{ message: "Failed to process metafield definition" }] };
  }
}

// Component
export default function CollectionMetafieldList() {
  const { metafieldDefinitions, shop } = useLoaderData() as LoaderData;
  const navigate = useNavigate();
  const fetcher = useFetcher();

  const [active, setActive] = useState(false);
  const [deleteModalActive, setDeleteModalActive] = useState(false);
  const [selectedDefinition, setSelectedDefinition] = useState<MetafieldDefinition | null>(null);
  const [formData, setFormData] = useState({
    name: "",
    namespace: "custom",
    key: "",
    type: "single_line_text_field",
    description: ""
  });
  const [actionMenuActive, setActionMenuActive] = useState<string | null>(null);

  // Function to redirect to specific collection metafield definition in Shopify admin
  const redirectToShopifyAdmin = (definitionId: string) => {
    // Extract the numeric ID from the GID (format: gid://shopify/MetafieldDefinition/123456789)
    const idParts = definitionId.split('/');
    const numericDefinitionId = idParts[idParts.length - 1];
    
    // Construct the Shopify admin URL for specific collection metafield definition
    const adminUrl = `https://admin.shopify.com/store/${shop}/settings/custom_data/collection/metafields/${numericDefinitionId}`;
    
    // Open in new tab
    window.open(adminUrl, '_blank');
  };

  const metafieldTypes = [
    { label: "Single Line Text", value: "single_line_text_field" },
    { label: "Multi Line Text", value: "multi_line_text_field" },
    { label: "Number Integer", value: "number_integer" },
    { label: "JSON", value: "json" },
    { label: "Date", value: "date" },
    { label: "Rating", value: "rating" },
    { label: "Color", value: "color" },
    { label: "True or False", value: "boolean" },
    { label: "URL", value: "url" }
  ];

  const handleInputChange = useCallback((field: string) => (value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  }, []);

  // Updated: Only submit for create (removed edit functionality)
  const handleFormSubmit = useCallback(() => {
    // For create: send all fields
    fetcher.submit(
      { 
        ...formData, 
        actionType: "create" as const
      }, 
      { method: "post" }
    );
  }, [fetcher, formData]);

  const handleDeleteSubmit = useCallback(() => {
    fetcher.submit({ actionType: "delete", definitionId: selectedDefinition?.id || "" }, { method: "post" });
  }, [fetcher, selectedDefinition]);

  // Updated handleViewClick to use the specific metafield definition ID
  const handleViewClick = useCallback((definition: MetafieldDefinition) => {
    redirectToShopifyAdmin(definition.id);
    setActionMenuActive(null);
  }, []);

  const handleDeleteClick = useCallback((definition: MetafieldDefinition) => {
    setSelectedDefinition(definition);
    setDeleteModalActive(true);
    setActionMenuActive(null);
  }, []);

  const handleOpenModal = useCallback(() => {
    setSelectedDefinition(null);
    setActive(true);
  }, []);

  const handleCloseModal = useCallback(() => {
    setActive(false);
    setSelectedDefinition(null);
  }, []);

  useEffect(() => {
    if (active && !selectedDefinition) {
      setFormData({ name: "", namespace: "custom", key: "", type: "single_line_text_field", description: "" });
    }
  }, [active, selectedDefinition]);

  useEffect(() => {
    if (fetcher.data?.success) {
      setActive(false);
      setDeleteModalActive(false);
      setSelectedDefinition(null);
      setFormData({ name: "", namespace: "custom", key: "", type: "single_line_text_field", description: "" });
    }
  }, [fetcher.data]);

  const resourceName = { 
    singular: "metafield definition", 
    plural: "metafield definitions" 
  };

  const rowMarkup = metafieldDefinitions.map((def, index) => (
    <IndexTable.Row id={def.id} key={def.id} position={index}>
      <IndexTable.Cell>
        <Text variant="bodyMd" fontWeight="bold" as="span">
          {def.name}
        </Text>
      </IndexTable.Cell>
      <IndexTable.Cell>{def.namespace}</IndexTable.Cell>
      <IndexTable.Cell>{def.key}</IndexTable.Cell>
      <IndexTable.Cell>
        <Badge tone="info">{def.type.name.replace(/_/g, " ")}</Badge>
      </IndexTable.Cell>
      <IndexTable.Cell>{def.description || "-"}</IndexTable.Cell>
      <IndexTable.Cell>
        <Badge tone="success">COLLECTION</Badge>
      </IndexTable.Cell>
      <IndexTable.Cell>
        <InlineStack align="end">
          <Popover
            active={actionMenuActive === def.id}
            activator={
              <Button 
                variant="tertiary" 
                onClick={() => setActionMenuActive(actionMenuActive === def.id ? null : def.id)} 
                disclosure
              >
                Actions
              </Button>
            }
            onClose={() => setActionMenuActive(null)}
          >
            <ActionList
              actionRole="menuitem"
              items={[
                { content: "View", onAction: () => handleViewClick(def) },
                { content: "Delete", onAction: () => handleDeleteClick(def) },
              ]}
            />
          </Popover>
        </InlineStack>
      </IndexTable.Cell>
    </IndexTable.Row>
  ));

  return (
    <Page 
      title="Collection Metafield Definitions" 
      backAction={{ content: "Back", onAction: () => navigate("/app") }}
      primaryAction={{ content: "Add Definition", onAction: handleOpenModal }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <IndexTable
              resourceName={resourceName}
              itemCount={metafieldDefinitions.length}
              headings={[
                { title: "Name" }, 
                { title: "Namespace" }, 
                { title: "Key" },
                { title: "Type" }, 
                { title: "Description" }, 
                { title: "Used In" }, 
                { title: "Actions" }
              ]}
              selectable={false}
            >
              {rowMarkup}
            </IndexTable>
          </Card>
        </Layout.Section>
      </Layout>

      {/* Add Modal (Edit functionality removed) */}
      <Modal 
        open={active} 
        onClose={handleCloseModal}
        title="Add Metafield Definition"
        primaryAction={{ 
          content: "Save", 
          onAction: handleFormSubmit, 
          loading: fetcher.state === "submitting",
          disabled:fetcher.state === "submitting"
        }}
        secondaryActions={[{ 
          content: "Cancel", 
          onAction: handleCloseModal,
          disabled: fetcher.state === "submitting"
        }]} 
      >
        <Modal.Section>
          <FormLayout>
            <TextField 
              label="Name" 
              value={formData.name} 
              onChange={handleInputChange("name")} 
              autoComplete="off" 
              requiredIndicator 
              disabled={fetcher.state === "submitting"}
            />
            <TextField 
              label="Namespace" 
              value={formData.namespace} 
              onChange={handleInputChange("namespace")} 
              autoComplete="off" 
              requiredIndicator 
              disabled={fetcher.state === "submitting"}
            />
            <TextField 
              label="Key" 
              value={formData.key} 
              onChange={handleInputChange("key")} 
              autoComplete="off" 
              requiredIndicator 
              disabled={fetcher.state === "submitting"}
            />
            <Select 
              label="Type" 
              options={metafieldTypes} 
              value={formData.type} 
              onChange={handleInputChange("type")} 
              requiredIndicator 
              disabled={fetcher.state === "submitting"}
            />
            <TextField 
              label="Description" 
              value={formData.description} 
              onChange={handleInputChange("description")} 
              multiline={3} 
              autoComplete="off"
              disabled={fetcher.state === "submitting"}
            />
            {fetcher.data?.errors && (
              <BlockStack gap="200">
                {fetcher.data.errors.map((e: any, i: number) => (
                  <Badge key={i} tone="critical">{e.message}</Badge>
                ))}
              </BlockStack>
            )}
          </FormLayout>
        </Modal.Section>
      </Modal>

      {/* Delete Modal */}
      <Modal 
        open={deleteModalActive} 
        onClose={() => setDeleteModalActive(false)}
        title="Delete Metafield Definition"
        primaryAction={{ 
          content: "Delete", 
          onAction: handleDeleteSubmit, 
          destructive: true, 
          loading: fetcher.state === "submitting",
          disabled: fetcher.state === "submitting"
        }}
        secondaryActions={[{ 
          content: "Cancel", 
          onAction: () => setDeleteModalActive(false),
          disabled: fetcher.state === "submitting"
        }]} 
      >
        <Modal.Section>
          <BlockStack gap="200">
            <Text as="p">
              Are you sure you want to delete "{selectedDefinition?.name}"? This action cannot be undone.
            </Text>
            <Text as="p">
              This will affect all collections using this metafield definition.
            </Text>
          </BlockStack>
        </Modal.Section>
      </Modal>
    </Page>
  );
}