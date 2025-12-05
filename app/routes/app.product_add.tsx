// import type { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
// import { json } from "@remix-run/node";
// import { useLoaderData, useSubmit, useActionData, useNavigate } from "react-router";
// import {
//   Page,
//   Card,
//   TextField,
//   Select,
//   Button,
//   Text,
//   InlineStack,
//   BlockStack,
//   Banner,
//   Thumbnail,
//   Grid,
//   Divider,
//   Layout,
//   Box,
//   Icon,
// } from "@shopify/polaris";
// import { useState, useEffect, useRef } from "react";
// import { authenticate } from "../shopify.server";
// import { PlusCircleIcon, DeleteIcon } from "@shopify/polaris-icons";

// const GET_COLLECTIONS = `
//   query GetCollections {
//     collections(first: 50) {
//       edges {
//         node {
//           id
//           title
//         }
//       }
//     }
//   }
// `;

// const CREATE_STAGED_UPLOADS = `
//   mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
//     stagedUploadsCreate(input: $input) {
//       stagedTargets {
//         url
//         resourceUrl
//         parameters {
//           name
//           value
//         }
//       }
//       userErrors {
//         field
//         message
//       }
//     }
//   }
// `;

// const ADD_MEDIA_TO_PRODUCT = `
//   mutation productCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
//     productCreateMedia(productId: $productId, media: $media) {
//       media {
//         ... on MediaImage {
//           id
//           image {
//             url
//             altText
//           }
//         }
//       }
//       userErrors {
//         field
//         message
//       }
//     }
//   }
// `;

// const ADD_TO_COLLECTION = `
//   mutation collectionAddProducts($id: ID!, $productIds: [ID!]!) {
//     collectionAddProducts(id: $id, productIds: $productIds) {
//       userErrors {
//         field
//         message
//       }
//     }
//   }
// `;

// /* ============= Helper Functions ============= */
// function convertGoogleDriveFileUrl(shareableUrl: string): string {
//   const fileMatch = shareableUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || shareableUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
//   if (fileMatch) {
//     const fileId = fileMatch[1];
//     return `https://drive.google.com/uc?export=view&id=${fileId}`;
//   }
//   if (shareableUrl.includes("drive.google.com/uc")) return shareableUrl;
//   throw new Error("Invalid Google Drive URL format");
// }

// async function validateImageUrl(url: string): Promise<boolean> {
//   try {
//     const res = await fetch(url, { method: "HEAD" });
//     const type = res.headers.get("content-type");
//     return res.ok && type?.startsWith("image/");
//   } catch {
//     return false;
//   }
// }

// /* ============= Types ============= */
// interface ProductVariant {
//   id: string;
//   option1: string;
//   option2: string;
//   option3: string;
//   price: string;
//   compareAtPrice: string;
//   sku: string;
//   barcode: string;
//   inventoryQuantity: string;
//   inventoryManagement: boolean;
//   requiresShipping: boolean;
//   taxable: boolean;
//   weight: string;
//   weightUnit: string;
// }

// interface ProductOption {
//   id: string;
//   name: string;
//   values: string[];
// }

// interface DriveUrlField {
//   id: string;
//   urls: string;
// }

// /* ============= Loader ============= */
// export async function loader({ request }: LoaderFunctionArgs) {
//   const { admin } = await authenticate.admin(request);
//   try {
//     const resp = await admin.graphql(GET_COLLECTIONS);
//     const jsonResp = await resp.json();
//     const collections = jsonResp.data.collections.edges.map((c: any) => ({
//       label: c.node.title,
//       value: c.node.id,
//     }));
//     return json({ collections });
//   } catch {
//     return json({ collections: [] });
//   }
// }

// /* ============= Action ============= */
// export async function action({ request }: ActionFunctionArgs) {
//   const { admin, session } = await authenticate.admin(request);
//   try {
//     const formData = await request.formData();
//     const title = (formData.get("title") as string) ?? "";
//     if (!title.trim()) return json({ success: false, message: "Title required" });

//     // Parse options and variants from form data
//     const options: ProductOption[] = [];
//     const variants: ProductVariant[] = [];
    
//     // Extract options
//     let optionIndex = 0;
//     while (formData.get(`options[${optionIndex}].name`)) {
//       const name = formData.get(`options[${optionIndex}].name`) as string;
//       const valuesString = formData.get(`options[${optionIndex}].values`) as string;
//       if (name && valuesString) {
//         options.push({
//           id: `option-${optionIndex}`,
//           name,
//           values: valuesString.split(',').map(v => v.trim()).filter(v => v)
//         });
//       }
//       optionIndex++;
//     }

//     // Extract variants
//     let variantIndex = 0;
//     while (formData.get(`variants[${variantIndex}].price`)) {
//       variants.push({
//         id: `variant-${variantIndex}`,
//         option1: (formData.get(`variants[${variantIndex}].option1`) as string) || '',
//         option2: (formData.get(`variants[${variantIndex}].option2`) as string) || '',
//         option3: (formData.get(`variants[${variantIndex}].option3`) as string) || '',
//         price: (formData.get(`variants[${variantIndex}].price`) as string) || '0.00',
//         compareAtPrice: (formData.get(`variants[${variantIndex}].compareAtPrice`) as string) || '',
//         sku: (formData.get(`variants[${variantIndex}].sku`) as string) || '',
//         barcode: (formData.get(`variants[${variantIndex}].barcode`) as string) || '',
//         inventoryQuantity: (formData.get(`variants[${variantIndex}].inventoryQuantity`) as string) || '0',
//         inventoryManagement: formData.get(`variants[${variantIndex}].inventoryManagement`) === 'true',
//         requiresShipping: formData.get(`variants[${variantIndex}].requiresShipping`) !== 'false',
//         taxable: formData.get(`variants[${variantIndex}].taxable`) !== 'false',
//         weight: (formData.get(`variants[${variantIndex}].weight`) as string) || '0',
//         weightUnit: (formData.get(`variants[${variantIndex}].weightUnit`) as string) || 'kg',
//       });
//       variantIndex++;
//     }

//     const productPayload: any = {
//       product: {
//         title: title.trim(),
//         body_html: (formData.get("description") as string) ?? "",
//         product_type: formData.get("productType") || undefined,
//         vendor: formData.get("vendor") || undefined,
//         tags: formData.get("tags") || undefined,
//         status: formData.get("status") || "draft",
//       }
//     };

//     // Add options to payload
//     if (options.length > 0) {
//       productPayload.product.options = options.map(opt => ({
//         name: opt.name,
//         values: opt.values
//       }));
//     }

//     // Add variants to payload
//     if (variants.length > 0) {
//       productPayload.product.variants = variants.map(variant => ({
//         option1: variant.option1 || undefined,
//         option2: variant.option2 || undefined,
//         option3: variant.option3 || undefined,
//         price: variant.price,
//         compare_at_price: variant.compareAtPrice || undefined,
//         sku: variant.sku || undefined,
//         barcode: variant.barcode || undefined,
//         inventory_management: variant.inventoryManagement ? "shopify" : null,
//         inventory_quantity: variant.inventoryManagement ? parseInt(variant.inventoryQuantity, 10) : undefined,
//         requires_shipping: variant.requiresShipping,
//         taxable: variant.taxable,
//         weight: parseFloat(variant.weight),
//         weight_unit: variant.weightUnit,
//       }));
//     } else {
//       // Default variant if no variants provided - use the main product price
//       productPayload.product.variants = [
//         {
//           price: (formData.get("price") as string) || "0.00",
//           compare_at_price: formData.get("compareAtPrice") || undefined,
//           sku: formData.get("sku") || undefined,
//           barcode: formData.get("barcode") || undefined,
//           inventory_management: formData.get("trackQuantity") === "true" ? "shopify" : null,
//           inventory_quantity:
//             formData.get("trackQuantity") === "true"
//               ? parseInt((formData.get("quantity") as string) ?? "0", 10)
//               : undefined,
//           requires_shipping: formData.get("requiresShipping") === "true",
//           taxable: formData.get("taxable") === "true",
//         },
//       ];
//     }

//     const headers: HeadersInit = {
//       "Content-Type": "application/json",
//       "X-Shopify-Access-Token": session.accessToken || "",
//     };

//     // Create product via REST (returns numeric ID and GraphQL admin ID)
//     const response = await fetch(`https://${session.shop}/admin/api/2024-01/products.json`, {
//       method: "POST",
//       headers,
//       body: JSON.stringify(productPayload),
//     });

//     const result = await response.json();
//     if (!response.ok || !result.product?.id)
//       throw new Error(result.errors || "Shopify product creation failed");

//     const productId = result.product.id;
//     const productGID = result.product.admin_graphql_api_id
//       ? result.product.admin_graphql_api_id
//       : `gid://shopify/Product/${productId}`;

//     /* ============= Add Images from Google Drive URLs ============= */
//     let attached = 0;
//     let driveUrlIndex = 0;
//     const allImageUrls: string[] = [];

//     // Collect all Google Drive URLs from all fields
//     while (formData.get(`driveUrls[${driveUrlIndex}]`)) {
//       const urlsField = formData.get(`driveUrls[${driveUrlIndex}]`) as string;
//       if (urlsField.trim()) {
//         const urls = urlsField.split("\n").map((s) => s.trim()).filter(Boolean);
//         allImageUrls.push(...urls);
//       }
//       driveUrlIndex++;
//     }

//     // Process all collected URLs
//     for (const url of allImageUrls) {
//       try {
//         const direct = convertGoogleDriveFileUrl(url);
//         const valid = await validateImageUrl(direct);
//         if (!valid) {
//           console.warn(`Invalid image URL skipped: ${url}`);
//           continue;
//         }
        
//         const addMedia = await admin.graphql(ADD_MEDIA_TO_PRODUCT, {
//           variables: {
//             productId: productGID,
//             media: [{ alt: title, mediaContentType: "IMAGE", originalSource: direct }],
//           },
//         });
        
//         const resMedia = await addMedia.json();
//         if (!resMedia.data?.productCreateMedia?.userErrors?.length) {
//           attached++;
//         } else {
//           console.warn("User errors adding media:", resMedia.data.productCreateMedia.userErrors);
//         }
//       } catch (er) {
//         console.warn("Bad image skipped", er, "URL:", url);
//       }
//     }

//     /* ============= Add to Collection ============= */
//     const collectionId = formData.get("collection") as string | undefined;
//     if (collectionId) {
//       await admin.graphql(ADD_TO_COLLECTION, {
//         variables: { id: collectionId, productIds: [productGID] },
//       });
//     }

//     return json({
//       success: true,
//       message: `✅ Product created successfully with ${attached} image(s) and ${variants.length || 1} variant(s)!`,
//       productId: productGID,
//     });
//   } catch (e: any) {
//     console.error("Error creating product:", e);
//     return json({ success: false, message: e.message });
//   }
// }

// /* ============= React Component ============= */
// export default function AddProductPage() {
//   const { collections } = useLoaderData<{ collections: { label: string; value: string }[] }>();
//   const submit = useSubmit();
//   const actionData = useActionData<any>();
//   const navigate = useNavigate();
//   const formRef = useRef<HTMLFormElement>(null);
//   const [isSubmitting, setIsSubmitting] = useState(false);
  
//   // State for multiple Google Drive URL fields
//   const [driveUrlFields, setDriveUrlFields] = useState<DriveUrlField[]>([
//     { id: 'drive-0', urls: '' }
//   ]);
  
//   // State for options and variants - starting with empty options
//   const [options, setOptions] = useState<ProductOption[]>([]);
  
//   const [variants, setVariants] = useState<ProductVariant[]>([]);

//   const [formData, setFormData] = useState({
//     title: "",
//     description: "",
//     productType: "",
//     vendor: "",
//     collection: "",
//     price: "0.00", // Main product price field
//     compareAtPrice: "",
//     sku: "",
//     barcode: "",
//     tags: "",
//     quantity: "0",
//     trackQuantity: "false",
//     requiresShipping: "true",
//     taxable: "true",
//     status: "draft",
//   });

//   // Generate variants when options change
//   useEffect(() => {
//     if (options.length === 0) {
//       setVariants([]);
//       return;
//     }

//     const generateVariants = () => {
//       const values = options.map(opt => opt.values);
//       const combinations: string[][] = [];

//       function generateCombinations(current: string[], depth: number) {
//         if (depth === values.length) {
//           combinations.push([...current]);
//           return;
//         }
//         for (let i = 0; i < values[depth].length; i++) {
//           current[depth] = values[depth][i];
//           generateCombinations(current, depth + 1);
//         }
//       }

//       generateCombinations([], 0);

//       const newVariants = combinations.map((combination, index) => ({
//         id: `variant-${index}`,
//         option1: combination[0] || '',
//         option2: combination[1] || '',
//         option3: combination[2] || '',
//         price: formData.price, // Use main product price as default for variants
//         compareAtPrice: formData.compareAtPrice,
//         sku: '',
//         barcode: '',
//         inventoryQuantity: formData.quantity,
//         inventoryManagement: formData.trackQuantity === 'true',
//         requiresShipping: formData.requiresShipping === 'true',
//         taxable: formData.taxable === 'true',
//         weight: '0',
//         weightUnit: 'kg',
//       }));

//       setVariants(newVariants);
//     };

//     generateVariants();
//   }, [options, formData.price, formData.compareAtPrice, formData.quantity, formData.trackQuantity, formData.requiresShipping, formData.taxable]);

//   const handle = (f: keyof typeof formData) => (v: string) =>
//     setFormData((p) => ({ ...p, [f]: v }));

//   // Drive URL field management
//   const addDriveUrlField = () => {
//     const newField: DriveUrlField = {
//       id: `drive-${Date.now()}`,
//       urls: ''
//     };
//     setDriveUrlFields([...driveUrlFields, newField]);
//   };

//   const updateDriveUrlField = (id: string, urls: string) => {
//     setDriveUrlFields(fields => 
//       fields.map(field => 
//         field.id === id ? { ...field, urls } : field
//       )
//     );
//   };

//   const removeDriveUrlField = (id: string) => {
//     if (driveUrlFields.length > 1) {
//       setDriveUrlFields(fields => fields.filter(field => field.id !== id));
//     }
//   };

//   const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
//     e.preventDefault();
//     setIsSubmitting(true);
//     const fd = new FormData();
    
//     // Add basic form data
//     Object.entries(formData).forEach(([k, v]) => fd.append(k, v));
    
//     // Add drive URLs
//     driveUrlFields.forEach((field, index) => {
//       if (field.urls.trim()) {
//         fd.append(`driveUrls[${index}]`, field.urls);
//       }
//     });
    
//     // Add options
//     options.forEach((option, index) => {
//       fd.append(`options[${index}].name`, option.name);
//       fd.append(`options[${index}].values`, option.values.join(','));
//     });
    
//     // Add variants
//     variants.forEach((variant, index) => {
//       Object.entries(variant).forEach(([key, value]) => {
//         if (key !== 'id') {
//           fd.append(`variants[${index}].${key}`, value.toString());
//         }
//       });
//     });
    
//     submit(fd, { method: "post" });
//   };

//   // Option management functions
//   const addOption = () => {
//     const newOption: ProductOption = {
//       id: `option-${Date.now()}`,
//       name: '',
//       values: ['']
//     };
//     setOptions([...options, newOption]);
//   };

//   const updateOption = (index: number, field: 'name' | 'values', value: string | string[]) => {
//     const newOptions = [...options];
//     if (field === 'name') {
//       newOptions[index].name = value as string;
//     } else {
//       newOptions[index].values = value as string[];
//     }
//     setOptions(newOptions);
//   };

//   const removeOption = (index: number) => {
//     const newOptions = options.filter((_, i) => i !== index);
//     setOptions(newOptions);
//   };

//   const addOptionValue = (optionIndex: number) => {
//     const newOptions = [...options];
//     newOptions[optionIndex].values.push('');
//     setOptions(newOptions);
//   };

//   const updateOptionValue = (optionIndex: number, valueIndex: number, value: string) => {
//     const newOptions = [...options];
//     newOptions[optionIndex].values[valueIndex] = value;
//     setOptions(newOptions);
//   };

//   const removeOptionValue = (optionIndex: number, valueIndex: number) => {
//     const newOptions = [...options];
//     newOptions[optionIndex].values = newOptions[optionIndex].values.filter((_, i) => i !== valueIndex);
//     setOptions(newOptions);
//   };

//   // Variant management functions
//   const updateVariant = (index: number, field: keyof ProductVariant, value: string) => {
//     const newVariants = [...variants];
//     newVariants[index] = { ...newVariants[index], [field]: value };
//     setVariants(newVariants);
//   };

//   useEffect(() => {
//     if (actionData?.success) setTimeout(() => navigate("/app/product_list"), 2000);
//   }, [actionData]);

//   return (
//     <Page title="Add Product">
//       <Layout>
//         <Layout.Section>
//           {actionData && (
//             <Banner tone={actionData.success ? "success" : "critical"} title={actionData.message} />
//           )}
//           <Card>
//             <form ref={formRef} onSubmit={handleSubmit}>
//               <BlockStack gap="400">
//                 {/* Basic Information */}
//                 <Text variant="headingMd" as="h2">Basic Information</Text>
//                 <Grid>
//                   <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                     <TextField
//                       label="Title"
//                       value={formData.title}
//                       onChange={handle("title")}
//                       autoComplete="off"
//                       requiredIndicator
//                     />
//                   </Grid.Cell>
//                   <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                     <Select
//                       label="Status"
//                       options={[
//                         { label: "Draft", value: "draft" },
//                         { label: "Active", value: "active" },
//                       ]}
//                       value={formData.status}
//                       onChange={handle("status")}
//                     />
//                   </Grid.Cell>
//                 </Grid>

//                 <TextField
//                   label="Description"
//                   multiline={4}
//                   value={formData.description}
//                   onChange={handle("description")}
//                   autoComplete="off"
//                 />

//                 <Grid>
//                   <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                     <TextField
//                       label="Product Type"
//                       value={formData.productType}
//                       onChange={handle("productType")}
//                       autoComplete="off"
//                       helpText="e.g., Shirt, Electronics, Book"
//                     />
//                   </Grid.Cell>
//                   <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                     <TextField
//                       label="Vendor"
//                       value={formData.vendor}
//                       onChange={handle("vendor")}
//                       autoComplete="off"
//                     />
//                   </Grid.Cell>
//                 </Grid>

//                 {/* Product Price Section - Only show when no variants */}
//                 {options.length === 0 && (
//                   <Grid>
//                     <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                       <TextField
//                         label="Price"
//                         type="number"
//                         prefix="$"
//                         step={0.01}
//                         value={formData.price}
//                         onChange={handle("price")}
//                         autoComplete="off"
//                         requiredIndicator
//                       />
//                     </Grid.Cell>
//                     <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                       <TextField
//                         label="Compare at price"
//                         type="number"
//                         prefix="$"
//                         step={0.01}
//                         value={formData.compareAtPrice}
//                         onChange={handle("compareAtPrice")}
//                         autoComplete="off"
//                       />
//                     </Grid.Cell>
//                     <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                       <TextField
//                         label="SKU"
//                         value={formData.sku}
//                         onChange={handle("sku")}
//                         autoComplete="off"
//                       />
//                     </Grid.Cell>
//                   </Grid>
//                 )}

//                 <TextField
//                   label="Tags"
//                   value={formData.tags}
//                   onChange={handle("tags")}
//                   autoComplete="off"
//                   helpText="Separate tags with commas"
//                 />

//                 {/* Inventory & Shipping - Only show when no variants */}
//                 {options.length === 0 && (
//                   <>
//                     <Text variant="headingSm" as="h3">Inventory & Shipping</Text>
//                     <Grid>
//                       <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                         <TextField
//                           label="Quantity"
//                           type="number"
//                           value={formData.quantity}
//                           onChange={handle("quantity")}
//                           autoComplete="off"
//                           disabled={formData.trackQuantity !== 'true'}
//                         />
//                       </Grid.Cell>
//                       <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                         <Select
//                           label="Track quantity"
//                           options={[
//                             { label: "Don't track quantity", value: "false" },
//                             { label: "Track quantity", value: "true" },
//                           ]}
//                           value={formData.trackQuantity}
//                           onChange={handle("trackQuantity")}
//                         />
//                       </Grid.Cell>
//                       <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                         <TextField
//                           label="Barcode"
//                           value={formData.barcode}
//                           onChange={handle("barcode")}
//                           autoComplete="off"
//                         />
//                       </Grid.Cell>
//                     </Grid>

//                     <Grid>
//                       <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                         <Select
//                           label="Requires shipping"
//                           options={[
//                             { label: "Yes", value: "true" },
//                             { label: "No", value: "false" },
//                           ]}
//                           value={formData.requiresShipping}
//                           onChange={handle("requiresShipping")}
//                         />
//                       </Grid.Cell>
//                       <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
//                         <Select
//                           label="Taxable"
//                           options={[
//                             { label: "Yes", value: "true" },
//                             { label: "No", value: "false" },
//                           ]}
//                           value={formData.taxable}
//                           onChange={handle("taxable")}
//                         />
//                       </Grid.Cell>
//                     </Grid>
//                   </>
//                 )}

//                 {/* Variants Section */}
//                 <Text variant="headingMd" as="h2">Variants</Text>
//                 <Banner tone="info">
//                   Add options like size or color to create variants for this product. Each combination of options will create a separate variant.
//                   {options.length === 0 && " If you don't add any options, the product will have a single variant with the price and inventory settings above."}
//                 </Banner>

//                 {/* Options Management */}
//                 <BlockStack gap="300">
//                   <InlineStack align="space-between">
//                     <Text variant="headingSm" as="h3">Options</Text>
//                     <Button onClick={addOption} icon={PlusCircleIcon}>
//                       Add option
//                     </Button>
//                   </InlineStack>

//                   {options.map((option, optionIndex) => (
//                     <Card key={option.id} padding="300">
//                       <BlockStack gap="300">
//                         <InlineStack align="space-between">
//                           <Box width="100%">
//                             <TextField
//                               label="Option name"
//                               value={option.name}
//                               onChange={(value) => updateOption(optionIndex, 'name', value)}
//                               placeholder="e.g., Size, Color, Material"
//                               autoComplete="off"
//                             />
//                           </Box>
//                           <Button
//                             destructive
//                             onClick={() => removeOption(optionIndex)}
//                             icon={DeleteIcon}
//                           />
//                         </InlineStack>

//                         <BlockStack gap="200">
//                           <Text variant="bodyMd" as="p">Option values</Text>
//                           {option.values.map((value, valueIndex) => (
//                             <InlineStack key={valueIndex} align="center" blockAlign="center">
//                               <Box width="100%">
//                                 <TextField
//                                   value={value}
//                                   onChange={(newValue) => updateOptionValue(optionIndex, valueIndex, newValue)}
//                                   placeholder="Enter option value"
//                                   autoComplete="off"
//                                 />
//                               </Box>
//                               <Button
//                                 destructive
//                                 onClick={() => removeOptionValue(optionIndex, valueIndex)}
//                                 icon={DeleteIcon}
//                                 disabled={option.values.length <= 1}
//                               />
//                             </InlineStack>
//                           ))}
//                           <Button onClick={() => addOptionValue(optionIndex)}>
//                             Add value
//                           </Button>
//                         </BlockStack>
//                       </BlockStack>
//                     </Card>
//                   ))}
//                 </BlockStack>

//                 {/* Variants Preview/Management */}
//                 {variants.length > 0 && (
//                   <BlockStack gap="300">
//                     <Text variant="headingSm" as="h3">
//                       Variants ({variants.length} total)
//                     </Text>
//                     <Banner tone="info">
//                       Each variant can have unique pricing, inventory, and shipping settings.
//                     </Banner>

//                     {variants.map((variant, variantIndex) => (
//                       <Card key={variant.id} padding="400">
//                         <BlockStack gap="400">
//                           <InlineStack align="space-between">
//                             <Text variant="bodyLg" as="p" fontWeight="bold">
//                               {[variant.option1, variant.option2, variant.option3]
//                                 .filter(Boolean)
//                                 .join(' / ') || 'Default variant'}
//                             </Text>
//                           </InlineStack>

//                           <Grid>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <TextField
//                                 label="Price"
//                                 type="number"
//                                 prefix="$"
//                                 step={0.01}
//                                 value={variant.price}
//                                 onChange={(value) => updateVariant(variantIndex, 'price', value)}
//                                 autoComplete="off"
//                                 requiredIndicator
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <TextField
//                                 label="Compare at price"
//                                 type="number"
//                                 prefix="$"
//                                 step={0.01}
//                                 value={variant.compareAtPrice}
//                                 onChange={(value) => updateVariant(variantIndex, 'compareAtPrice', value)}
//                                 autoComplete="off"
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <TextField
//                                 label="SKU"
//                                 value={variant.sku}
//                                 onChange={(value) => updateVariant(variantIndex, 'sku', value)}
//                                 autoComplete="off"
//                               />
//                             </Grid.Cell>
                            
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <TextField
//                                 label="Barcode"
//                                 value={variant.barcode}
//                                 onChange={(value) => updateVariant(variantIndex, 'barcode', value)}
//                                 autoComplete="off"
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <TextField
//                                 label="Quantity"
//                                 type="number"
//                                 value={variant.inventoryQuantity}
//                                 onChange={(value) => updateVariant(variantIndex, 'inventoryQuantity', value)}
//                                 autoComplete="off"
//                                 disabled={!variant.inventoryManagement}
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <Select
//                                 label="Track quantity"
//                                 options={[
//                                   { label: "Don't track quantity", value: "false" },
//                                   { label: "Track quantity", value: "true" },
//                                 ]}
//                                 value={variant.inventoryManagement.toString()}
//                                 onChange={(value) => updateVariant(variantIndex, 'inventoryManagement', value)}
//                               />
//                             </Grid.Cell>

//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <Select
//                                 label="Requires shipping"
//                                 options={[
//                                   { label: "Yes", value: "true" },
//                                   { label: "No", value: "false" },
//                                 ]}
//                                 value={variant.requiresShipping.toString()}
//                                 onChange={(value) => updateVariant(variantIndex, 'requiresShipping', value)}
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <Select
//                                 label="Taxable"
//                                 options={[
//                                   { label: "Yes", value: "true" },
//                                   { label: "No", value: "false" },
//                                 ]}
//                                 value={variant.taxable.toString()}
//                                 onChange={(value) => updateVariant(variantIndex, 'taxable', value)}
//                               />
//                             </Grid.Cell>
//                             <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
//                               <InlineStack align="end" blockAlign="center">
//                                 <Box width="60%">
//                                   <TextField
//                                     label="Weight"
//                                     type="number"
//                                     value={variant.weight}
//                                     onChange={(value) => updateVariant(variantIndex, 'weight', value)}
//                                     autoComplete="off"
//                                   />
//                                 </Box>
//                                 <Box width="40%">
//                                   <Select
//                                     label="Weight unit"
//                                     labelHidden
//                                     options={[
//                                       { label: "kg", value: "kg" },
//                                       { label: "g", value: "g" },
//                                       { label: "lb", value: "lb" },
//                                       { label: "oz", value: "oz" },
//                                     ]}
//                                     value={variant.weightUnit}
//                                     onChange={(value) => updateVariant(variantIndex, 'weightUnit', value)}
//                                   />
//                                 </Box>
//                               </InlineStack>
//                             </Grid.Cell>
//                           </Grid>
//                         </BlockStack>
//                       </Card>
//                     ))}
//                   </BlockStack>
//                 )}

//                 {/* Images Section */}
//                 <Text variant="headingMd" as="h2">Images</Text>
//                 <Banner tone="info">
//                   Add Google Drive image URLs. Paste public Drive links (Anyone with link → View). One URL per line in each field.
//                 </Banner>

//                 <BlockStack gap="300">
//                   <InlineStack align="space-between">
//                     <Text variant="headingSm" as="h3">Google Drive URLs</Text>
//                     <Button onClick={addDriveUrlField} icon={PlusCircleIcon}>
//                       Add URL field
//                     </Button>
//                   </InlineStack>

//                   {driveUrlFields.map((field, index) => (
//                     <Card key={field.id} padding="300">
//                       <BlockStack gap="300">
//                         <InlineStack align="space-between">
//                           <Box width="100%">
//                             <TextField
//                               label={`Google Drive Image URLs ${index + 1}`}
//                               multiline={3}
//                               value={field.urls}
//                               onChange={(value) => updateDriveUrlField(field.id, value)}
//                               autoComplete="off"
//                               helpText="Paste public Drive links. One URL per line."
//                             />
//                           </Box>
//                           <Button
//                             destructive
//                             onClick={() => removeDriveUrlField(field.id)}
//                             icon={DeleteIcon}
//                             disabled={driveUrlFields.length <= 1}
//                           />
//                         </InlineStack>
//                       </BlockStack>
//                     </Card>
//                   ))}
//                 </BlockStack>

//                 <Divider />

//                 {/* Collection */}
//                 <Text variant="headingMd" as="h2">Organization</Text>
//                 <Select
//                   label="Collection"
//                   options={[{ label: "Select...", value: "" }, ...collections]}
//                   value={formData.collection}
//                   onChange={handle("collection")}
//                   helpText="Add this product to a collection"
//                 />

//                 {/* Submit Button */}
//                 <InlineStack align="end">
//                   <Button submit variant="primary" disabled={isSubmitting}>
//                     {isSubmitting ? "Creating..." : "Save Product"}
//                   </Button>
//                 </InlineStack>
//               </BlockStack>
//             </form>
//           </Card>
//         </Layout.Section>
//       </Layout>
//     </Page>
//   );
// }