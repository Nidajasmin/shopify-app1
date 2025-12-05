// app/routes/app.product_metafield_list.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useLoaderData, useNavigate, useFetcher } from "react-router";
import {
Page,
Card,
Layout,
Button,
IndexTable,
TextField,
Select,
FormLayout,
Modal,
BlockStack,
Text,
Badge,
InlineStack,
ActionList,
Popover,
Banner,
Tabs,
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

export async function loader({ request }: LoaderFunctionArgs): Promise<LoaderData> {
const { admin, session } = await authenticate.admin(request);
try {
const response = await admin.graphql(`
query {
metafieldDefinitions(first: 50, ownerType: PRODUCT) {
edges { node { id name namespace key type { name } description ownerType } }
}
}
`);
const data = (await response.json()) as any;
const definitions = data.data.metafieldDefinitions.edges.map((edge: any) => edge.node);
return { metafieldDefinitions: definitions, shop: session.shop };
} catch (error) {
console.error("Error fetching product metafield definitions:", error);
return { metafieldDefinitions: [], shop: session.shop };
}
}

// UPDATED ACTION FUNCTION - Fixed create mutation to use collection's working structure
export async function action({ request }: ActionFunctionArgs) {
const { admin } = await authenticate.admin(request);
const formData = await request.formData();
const actionType = formData.get("actionType") as string;
const definitionId = formData.get("definitionId") as string;

const name = formData.get("name") as string;
const description = formData.get("description") as string;
const namespace = formData.get("namespace") as string;
const key = formData.get("key") as string;
const type = formData.get("type") as string;

try {
if (actionType === "delete") {
const response = await admin.graphql(
`#graphql
mutation DeleteMetafieldDefinition($id: ID!) {
metafieldDefinitionDelete(id: $id) { deletedDefinitionId userErrors { field message code } }
}`,
{ variables: { id: definitionId } },
);
const result = (await response.json()) as any;
if (result.data.metafieldDefinitionDelete.userErrors.length > 0) {
return { success: false, errors: result.data.metafieldDefinitionDelete.userErrors };
}
return { success: true, action: "delete" };
} else if (actionType === "edit") {
// CORRECTED: Use the proper identifying fields for update
const variables = {
definition: {
name: name,
description: description,
namespace: namespace,
key: key,
ownerType: "PRODUCT" as const,
},
};

const response = await admin.graphql(
`#graphql
mutation UpdateMetafieldDefinition($definition: MetafieldDefinitionUpdateInput!) {
metafieldDefinitionUpdate(definition: $definition) {
userErrors {
field
message
}
}
}`,
{ variables },
);
const result = (await response.json()) as any;

if (result.data.metafieldDefinitionUpdate.userErrors.length > 0) {
return { success: false, errors: result.data.metafieldDefinitionUpdate.userErrors };
}
return {
success: true,
action: "edit"
};
} else {
// UPDATED CREATE MUTATION: Using collection's working mutation structure
const response = await admin.graphql(
`#graphql
mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
metafieldDefinitionCreate(definition: $definition) {
createdDefinition {
id
name
namespace
key
type {
name
}
description
ownerType
}
userErrors {
field
message
code
}
}
}`,
{
variables: {
definition: {
name,
namespace,
key,
type,
description,
ownerType: "PRODUCT"
}
}
},
);
const result = (await response.json()) as any;
if (result.data.metafieldDefinitionCreate.userErrors.length > 0) {
return { success: false, errors: result.data.metafieldDefinitionCreate.userErrors };
}
return {
success: true,
action: "create",
definition: result.data.metafieldDefinitionCreate.createdDefinition
};
}
} catch (error) {
console.error("[ACTION] Caught an exception in the action function:", error);
const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
return { success: false, errors: [{ message: `Failed to process metafield definition: ${errorMessage}` }] };
}
}

export default function ProductMetafieldList() {
const { metafieldDefinitions, shop } = useLoaderData() as LoaderData;
const navigate = useNavigate();
const fetcher = useFetcher();

const [addModalActive, setAddModalActive] = useState(false);
const [viewModalActive, setViewModalActive] = useState(false);
const [deleteModalActive, setDeleteModalActive] = useState(false);
const [selectedDefinition, setSelectedDefinition] = useState<MetafieldDefinition | null>(null);
const [actionMenuActive, setActionMenuActive] = useState<string | null>(null);
// NEW: State for the product creation suggestion modal
const [productCreationModalActive, setProductCreationModalActive] = useState(false);
const [createdDefinition, setCreatedDefinition] = useState<MetafieldDefinition | null>(null);

// NEW: State for tabs - "One value" or "List of values"
const [selectedTab, setSelectedTab] = useState(0);

const [formData, setFormData] = useState({
name: "",
namespace: "custom",
key: "",
type: "single_line_text_field",
description: "",
});

// UPDATED: Separated single value and list value types to match Shopify admin
const singleValueTypes = [
{ label: "Single line text", value: "single_line_text_field" },
{ label: "Multi line text", value: "multi_line_text_field" },
{ label: "Number integer", value: "number_integer" },
{ label: "Number decimal", value: "number_decimal" },
{ label: "JSON", value: "json" },
{ label: "Date", value: "date" },
{ label: "Date and time", value: "date_time" },
{ label: "Rating", value: "rating" },
{ label: "Color", value: "color" },
{ label: "True or false", value: "boolean" },
{ label: "URL", value: "url" },
{ label: "Dimension", value: "dimension" },
{ label: "Volume", value: "volume" },
{ label: "Weight", value: "weight" },
{ label: "Money", value: "money" },
{ label: "Page reference", value: "page_reference" },
{ label: "Product reference", value: "product_reference" },
{ label: "Variant reference", value: "variant_reference" },
{ label: "Collection reference", value: "collection_reference" },
{ label: "File reference", value: "file_reference" },
];

const listValueTypes = [
{ label: "List of single line text", value: "list.single_line_text_field" },
{ label: "List of multi line text", value: "list.multi_line_text_field" },
{ label: "List of number integer", value: "list.number_integer" },
{ label: "List of number decimal", value: "list.number_decimal" },
{ label: "List of JSON", value: "list.json" },
{ label: "List of date", value: "list.date" },
{ label: "List of date and time", value: "list.date_time" },
{ label: "List of rating", value: "list.rating" },
{ label: "List of color", value: "list.color" },
{ label: "List of true or false", value: "list.boolean" },
{ label: "List of URL", value: "list.url" },
{ label: "List of dimension", value: "list.dimension" },
{ label: "List of volume", value: "list.volume" },
{ label: "List of weight", value: "list.weight" },
{ label: "List of money", value: "list.money" },
{ label: "List of page reference", value: "list.page_reference" },
{ label: "List of product reference", value: "list.product_reference" },
{ label: "List of variant reference", value: "list.variant_reference" },
{ label: "List of collection reference", value: "list.collection_reference" },
{ label: "List of file reference", value: "list.file_reference" },
];

// NEW: Tab configuration to match Shopify admin
const tabs = [
{
id: "one-value",
content: "One value",
panelID: "one-value-panel",
},
{
id: "list-of-values",
content: "List of values",
panelID: "list-of-values-panel",
},
];

const handleInputChange = useCallback((field: string) => (value: string) => {
setFormData((prev) => ({ ...prev, [field]: value }));
}, []);

// NEW: Handle tab change
const handleTabChange = useCallback((selectedTabIndex: number) => {
setSelectedTab(selectedTabIndex);
// Reset type when switching tabs
if (selectedTabIndex === 0) {
// One value tab
setFormData(prev => ({ ...prev, type: "single_line_text_field" }));
} else {
// List of values tab
setFormData(prev => ({ ...prev, type: "list.single_line_text_field" }));
}
}, []);

// CORRECTED: Send all identifying fields for edit
const handleFormSubmit = useCallback(() => {
if (selectedDefinition) {
// We are EDITING. Send name, description, and the original identifying fields
fetcher.submit(
{
definitionId: selectedDefinition.id,
name: formData.name,
description: formData.description,
namespace: selectedDefinition.namespace, // Use original namespace
key: selectedDefinition.key, // Use original key
actionType: "edit" as const,
},
{ method: "post" },
);
} else {
// We are CREATING, so send all fields
fetcher.submit(
{ ...formData, actionType: "create" as const },
{ method: "post" },
);
}
}, [fetcher, formData, selectedDefinition]);

const handleDeleteSubmit = useCallback(() => {
fetcher.submit(
{ actionType: "delete", definitionId: selectedDefinition?.id || "" },
{ method: "post" },
);
}, [fetcher, selectedDefinition]);

const handleViewClick = useCallback((definition: MetafieldDefinition) => {
setSelectedDefinition(definition);
setViewModalActive(true);
setActionMenuActive(null);
}, []);

const handleEditClick = useCallback((definition: MetafieldDefinition) => {
setSelectedDefinition(definition);
setFormData({
name: definition.name,
namespace: definition.namespace,
key: definition.key,
type: definition.type.name,
description: definition.description || "",
});
setAddModalActive(true);
setActionMenuActive(null);
}, []);

const handleDeleteClick = useCallback((definition: MetafieldDefinition) => {
setSelectedDefinition(definition);
setDeleteModalActive(true);
setActionMenuActive(null);
}, []);

const handleOpenAddModal = useCallback(() => {
setSelectedDefinition(null);
setFormData({ name: "", namespace: "custom", key: "", type: "single_line_text_field", description: "" });
setSelectedTab(0); // Reset to first tab
setAddModalActive(true);
}, []);

const handleCloseAddModal = useCallback(() => {
setAddModalActive(false);
setSelectedDefinition(null);
}, []);

const handleCloseViewModal = useCallback(() => {
setViewModalActive(false);
setSelectedDefinition(null);
}, []);

// NEW: Handle opening the product creation modal
const handleOpenProductCreationModal = useCallback(() => {
setProductCreationModalActive(true);
}, []);

// NEW: Handle closing the product creation modal
const handleCloseProductCreationModal = useCallback(() => {
setProductCreationModalActive(false);
setCreatedDefinition(null);
}, []);

// NEW: Handle navigating to product creation page
const handleNavigateToProductCreation = useCallback(() => {
if (createdDefinition) {
// Navigate to product creation page with the new metafield definition info
navigate(`/app/product_add?metafield=${createdDefinition.id}&type=${createdDefinition.type.name}`);
}
}, [createdDefinition, navigate]);

useEffect(() => {
if (fetcher.data?.success) {
setAddModalActive(false);
setDeleteModalActive(false);
setViewModalActive(false);
setSelectedDefinition(null);
setFormData({ name: "", namespace: "custom", key: "", type: "single_line_text_field", description: "" });
  
// NEW: If a new definition was created, show the product creation suggestion modal
if (fetcher.data.action === "create" && fetcher.data.definition) {
setCreatedDefinition(fetcher.data.definition);
setProductCreationModalActive(true);
}
}
}, [fetcher.data]);

const resourceName = { singular: "metafield definition", plural: "metafield definitions" };
const isEditMode = !!selectedDefinition;
// FIXED: Create a proper boolean variable for the submitting state
const isSubmitting = fetcher.state === "submitting";

const rowMarkup = metafieldDefinitions.map((def, index) => (
<IndexTable.Row id={def.id} key={def.id} position={index}>
<IndexTable.Cell><Text variant="bodyMd" fontWeight="bold" as="span">{def.name}</Text></IndexTable.Cell>
<IndexTable.Cell>{def.namespace}</IndexTable.Cell>
<IndexTable.Cell>{def.key}</IndexTable.Cell>
<IndexTable.Cell><Badge tone="info">{def.type.name.replace(/_/g, " ")}</Badge></IndexTable.Cell>
<IndexTable.Cell>{def.description || "-"}</IndexTable.Cell>
<IndexTable.Cell><Badge tone="success">PRODUCT</Badge></IndexTable.Cell>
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
{ content: "Edit", onAction: () => handleEditClick(def) },
{ content: "Delete", onAction: () => handleDeleteClick(def), destructive: true }
]}
/>
</Popover>
</InlineStack>
</IndexTable.Cell>
</IndexTable.Row>
));

return (
<Page
title="Product Metafield Definitions"
backAction={{ content: "Back", onAction: () => navigate("/app/metafields") }}
primaryAction={{ content: "Add Definition", onAction: handleOpenAddModal }}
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

<Modal
open={addModalActive}
onClose={handleCloseAddModal}
title={isEditMode ? "Edit Metafield Definition" : "Add product metafield definition"}
primaryAction={{
content: "Save",
onAction: handleFormSubmit,
loading: isSubmitting,
disabled: isSubmitting
}}
secondaryActions={[
{ content: "Cancel", onAction: handleCloseAddModal, disabled: isSubmitting }
]}
>
<Modal.Section>
<FormLayout>
<TextField
label="Name"
value={formData.name}
onChange={handleInputChange("name")}
autoComplete="off"
requiredIndicator
disabled={isSubmitting}
/>
<TextField
label="Namespace"
value={formData.namespace}
onChange={handleInputChange("namespace")}
autoComplete="off"
requiredIndicator
disabled={isEditMode || isSubmitting}
helpText={isEditMode ? "Namespace cannot be changed after creation." : undefined}
/>
<TextField
label="Key"
value={formData.key}
onChange={handleInputChange("key")}
autoComplete="off"
requiredIndicator
disabled={isEditMode || isSubmitting}
helpText={isEditMode ? "Key cannot be changed after creation." : undefined}
/>

{/* NEW: Tabs for One value and List of values */}
{!isEditMode && (
<Tabs tabs={tabs} selected={selectedTab} onSelect={handleTabChange}>
{selectedTab === 0 && (
<Card>
<Select
label="Select type"
options={singleValueTypes}
value={formData.type}
onChange={handleInputChange("type")}
requiredIndicator
disabled={isSubmitting}
/>
</Card>
)}
{selectedTab === 1 && (
<Card>
<Select
label="Select type"
options={listValueTypes}
value={formData.type}
onChange={handleInputChange("type")}
requiredIndicator
disabled={isSubmitting}
/>
</Card>
)}
</Tabs>
)}

{/* Keep the original dropdown for edit mode */}
{isEditMode && (
<Select
label="Type"
options={formData.type.startsWith("list.") ? listValueTypes : singleValueTypes}
value={formData.type}
onChange={handleInputChange("type")}
requiredIndicator
disabled={isEditMode || isSubmitting}
helpText={isEditMode ? "Type cannot be changed after creation." : undefined}
/>
)}

<TextField
label="Description"
value={formData.description}
onChange={handleInputChange("description")}
multiline={3}
autoComplete="off"
disabled={isSubmitting}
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

<Modal
open={viewModalActive}
onClose={handleCloseViewModal}
title="Metafield Definition Details"
primaryAction={{
content: "Edit",
onAction: () => {
handleCloseViewModal();
if (selectedDefinition) {
handleEditClick(selectedDefinition);
}
}
}}
secondaryActions={[
{
content: "View in Shopify Admin",
onAction: () => {
if (selectedDefinition) {
const idParts = selectedDefinition.id.split('/');
const numericId = idParts[idParts.length - 1];
window.open(`https://admin.shopify.com/store/${shop}/settings/custom_data/product/metafields/${numericId}`, '_blank');
}
}
}
]}
>
<Modal.Section>
{selectedDefinition && (
<BlockStack gap="400">
<Text as="h2" variant="headingMd">{selectedDefinition.name}</Text>
<BlockStack gap="200">
<Text as="p"><strong>Namespace:</strong> {selectedDefinition.namespace}</Text>
<Text as="p"><strong>Key:</strong> {selectedDefinition.key}</Text>
<Text as="p"><strong>Type:</strong> <Badge tone="info">{selectedDefinition.type.name.replace(/_/g, " ")}</Badge></Text>
<Text as="p"><strong>Description:</strong> {selectedDefinition.description || "No description provided"}</Text>
<Text as="p"><strong>Used In:</strong> <Badge tone="success">{selectedDefinition.ownerType}</Badge></Text>
</BlockStack>
</BlockStack>
)}
</Modal.Section>
</Modal>

<Modal
open={deleteModalActive}
onClose={() => setDeleteModalActive(false)}
title="Delete Metafield Definition"
primaryAction={{
content: "Delete",
onAction: handleDeleteSubmit,
destructive: true,
loading: isSubmitting,
disabled: isSubmitting
}}
secondaryActions={[
{ content: "Cancel", onAction: () => setDeleteModalActive(false), disabled: isSubmitting }
]}
>
<Modal.Section>
<BlockStack gap="200">
<Text as="p">Are you sure you want to delete "{selectedDefinition?.name}"? This action cannot be undone.</Text>
<Text as="p">This will affect all products using this metafield definition.</Text>
</BlockStack>
</Modal.Section>
</Modal>

{/* NEW: Product Creation Suggestion Modal */}
<Modal
open={productCreationModalActive}
onClose={handleCloseProductCreationModal}
title="Metafield Definition Created Successfully"
primaryAction={{
content: "Create Product with This Metafield",
onAction: handleNavigateToProductCreation
}}
secondaryActions={[
{ content: "Not Now", onAction: handleCloseProductCreationModal }
]}
>
<Modal.Section>
<BlockStack gap="400">
<Banner title="Success!">
Your metafield definition "{createdDefinition?.name}" has been created successfully.
</Banner>
<Text as="p">Would you like to create a product and add this metafield to it right now?</Text>
{createdDefinition && (
<BlockStack gap="200">
<Text as="p"><strong>Metafield Details:</strong></Text>
<Text as="p">Name: {createdDefinition.name}</Text>
<Text as="p">Namespace: {createdDefinition.namespace}</Text>
<Text as="p">Key: {createdDefinition.key}</Text>
<Text as="p">Type: {createdDefinition.type.name.replace(/_/g, " ")}</Text>
</BlockStack>
)}
</BlockStack>
</Modal.Section>
</Modal>
</Page>
);
}