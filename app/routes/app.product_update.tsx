// app/routes/app.product_update.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useActionData, useNavigate } from "react-router";
import {
  Page,
  Card,
  FormLayout,
  TextField,
  Button,
  Text,
  InlineStack,
  BlockStack,
  Banner,
  Thumbnail,
  DropZone,
  Grid,
  Checkbox,
  Divider,
  Layout,
  Modal,
  ResourceList,
  Avatar,
  ResourceItem,
  Badge,
} from "@shopify/polaris";
import { useState, useEffect, useRef } from "react";
import { authenticate } from "../shopify.server";

// =================
// GraphQL Queries / Mutations
// =================

const GET_PRODUCTS = `
  query GetProducts($first: Int!) {
    products(first: $first) {
      edges {
        node {
          id
          title
          handle
          status
          vendor
          productType
          tags
          createdAt
          updatedAt
          featuredImage {
            url
            altText
          }
          variants(first: 1) {
            edges {
              node {
                id
                price
                sku
                barcode
                inventoryItem {
                  id
                  tracked
                }
                inventoryLevels(first: 1) {
                  edges {
                    node {
                      id
                      available
                    }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`;

// UPDATE PRODUCT VARIANT - Update variant details
const UPDATE_PRODUCT_VARIANT = `
  mutation productVariantUpdate($input: ProductVariantInput!) {
    productVariantUpdate(input: $input) {
      productVariant {
        id
        price
        sku
        barcode
        inventoryItem {
          id
          tracked
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// ADJUST INVENTORY - Set inventory levels
const INVENTORY_ADJUST_QUANTITY = `
  mutation inventoryAdjustQuantity($input: InventoryAdjustQuantityInput!) {
    inventoryAdjustQuantity(input: $input) {
      inventoryLevel {
        id
        available
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const CREATE_STAGED_UPLOADS = `
  mutation stagedUploadsCreate($input: [StagedUploadInput!]!) {
    stagedUploadsCreate(input: $input) {
      stagedTargets {
        url
        resourceUrl
        parameters { 
          name 
          value 
        }
      }
      userErrors { 
        field 
        message 
      }
    }
  }
`;

// Updated mutation for product media
const UPDATE_PRODUCT_MEDIA = `
  mutation productUpdate($input: ProductUpdateInput!, $media: [CreateMediaInput!]) {
    productUpdate(input: $input, media: $media) {
      product {
        id
        media(first: 5) {
          edges {
            node {
              ... on MediaImage {
                image {
                  url
                  altText
                }
              }
            }
          }
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

// =================
// Types
// =================
type Product = {
  id: string;
  title: string;
  handle: string;
  status: string;
  vendor: string;
  productType: string;
  tags: string;
  createdAt: string;
  updatedAt: string;
  featuredImage?: {
    url: string;
    altText: string;
  };
  variants: {
    edges: Array<{
      node: {
        id: string;
        price: string;
        sku: string;
        barcode: string;
        inventoryItem: {
          id: string;
          tracked: boolean;
        };
        inventoryLevels: {
          edges: Array<{
            node: {
              id: string;
              available: number;
            };
          }>;
        };
      };
    }>;
  };
};

type LoaderData = { 
  products: Product[];
  shop: string;
};

type ActionData = { 
  success?: boolean; 
  message?: string; 
  errors?: string[];
  productId?: string;
};

type FormState = {
  sku: string;
  barcode: string;
  price: string;
  quantity: string;
  trackQuantity: boolean;
};

// =================
// Loader
// =================
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  
  try {
    const productsResp = await admin.graphql(GET_PRODUCTS, {
      variables: { first: 50 }
    });
    const productsResult = await productsResp.json();
    
    const products: Product[] = productsResult.data.products.edges.map(
      (edge: any) => edge.node
    );
    
    return { products, shop: session.shop };
  } catch (error) {
    console.error("Error loading products:", error);
    return { products: [], shop: session.shop };
  }
}

// =================
// Action
// =================
export async function action({ request }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  
  try {
    const formData = await request.formData();

    const productId = formData.get("productId") as string;
    const variantId = formData.get("variantId") as string;
    const inventoryItemId = formData.get("inventoryItemId") as string;
    const inventoryLevelId = formData.get("inventoryLevelId") as string;
    const sku = formData.get("sku") as string;
    const barcode = formData.get("barcode") as string;
    const price = (formData.get("price") as string) || "0.00";
    const trackQuantity = formData.get("trackQuantity") === "true";
    const quantity = formData.get("quantity") as string || "0";
    const imageFile = formData.get("image") as File;

    if (!productId || !variantId) {
      return json({
        success: false,
        message: "Product update failed",
        errors: ["Product ID is required"]
      });
    }

    console.log("Starting product update...");

    // 1️⃣ UPDATE VARIANT WITH PRICE AND OTHER DETAILS
    try {
      console.log("Step 1: Updating variant details...");
      
      const variantUpdateInput: any = {
        id: variantId,
        price: parseFloat(price).toFixed(2),
      };

      // Add optional fields only if they have values
      if (sku) variantUpdateInput.sku = sku;
      if (barcode) variantUpdateInput.barcode = barcode;

      const updateResponse = await admin.graphql(UPDATE_PRODUCT_VARIANT, {
        variables: { input: variantUpdateInput }
      });
      
      const updateResult = await updateResponse.json() as any;
      if (updateResult.data?.productVariantUpdate?.userErrors?.length > 0) {
        console.error("Variant update errors:", updateResult.data.productVariantUpdate.userErrors);
        return json({
          success: false,
          message: "Error updating product variant",
          errors: updateResult.data.productVariantUpdate.userErrors.map((e: any) => e.message)
        });
      } else {
        console.log("✅ Product variant updated successfully");
        
        // Set inventory quantity if tracking is enabled
        if (trackQuantity && inventoryLevelId) {
          try {
            const inventoryResponse = await admin.graphql(
              INVENTORY_ADJUST_QUANTITY,
              {
                variables: {
                  input: {
                    inventoryLevelId: inventoryLevelId,
                    availableDelta: parseInt(quantity) || 0
                  }
                }
              }
            );
            
            const inventoryResult = await inventoryResponse.json() as any;
            if (inventoryResult.data?.inventoryAdjustQuantity?.userErrors?.length > 0) {
              console.error("Inventory adjustment errors:", inventoryResult.data.inventoryAdjustQuantity.userErrors);
            } else {
              console.log("✅ Inventory quantity set successfully");
            }
          } catch (inventoryError) {
            console.error("Failed to set inventory quantity:", inventoryError);
          }
        }
      }
    } catch (updateError) {
      console.error("Failed to update product variant:", updateError);
      return json({
        success: false,
        message: "Failed to update product variant",
        errors: [updateError instanceof Error ? updateError.message : "Unknown error"]
      });
    }

    // 2️⃣ UPLOAD IMAGE (if provided)
    if (imageFile && imageFile.size > 0) {
      try {
        console.log("Step 2: Uploading image...");
        
        const stagedUploadsResponse = await admin.graphql(
          CREATE_STAGED_UPLOADS,
          {
            variables: {
              input: [{
                filename: imageFile.name,
                mimeType: imageFile.type,
                resource: "IMAGE",
                fileSize: imageFile.size.toString(),
                httpMethod: "POST"
              }]
            }
          }
        );

        const stagedUploadsResult = await stagedUploadsResponse.json() as any;
        const stagedUploadsData = stagedUploadsResult.data?.stagedUploadsCreate;

        if (stagedUploadsData?.userErrors?.length > 0) {
          throw new Error("Failed to generate upload URL");
        }
        
        const stagedTarget = stagedUploadsData?.stagedTargets?.[0];
        if (!stagedTarget) {
          throw new Error("No staged target returned");
        }

        // Upload file
        const uploadFormData = new FormData();
        stagedTarget.parameters.forEach(({ name, value }: { name: string; value: string }) => {
          uploadFormData.append(name, value);
        });
        uploadFormData.append('file', imageFile);

        const uploadResponse = await fetch(stagedTarget.url, {
          method: 'POST',
          body: uploadFormData
        });

        if (!uploadResponse.ok) {
          throw new Error("File upload failed");
        }

        // Add media to product
        const mediaResponse = await admin.graphql(
          UPDATE_PRODUCT_MEDIA,
          {
            variables: { 
              input: {
                id: productId
              },
              media: [{
                originalSource: stagedTarget.resourceUrl,
                mediaContentType: "IMAGE",
                alt: "Product image"
              }]
            }
          }
        );

        const mediaResult = await mediaResponse.json() as any;
        const mediaData = mediaResult.data?.productUpdate;

        if (mediaData?.userErrors?.length > 0) {
          console.error("Image attachment failed:", mediaData.userErrors);
        } else {
          console.log("✅ Image uploaded successfully");
        }

      } catch (imageError: any) {
        console.error("Image upload failed:", imageError);
      }
    }

    console.log("🎉 PRODUCT UPDATE COMPLETED SUCCESSFULLY!");
    return json({ 
      success: true, 
      message: "Product updated successfully!",
      productId: productId
    });

  } catch (error: any) {
    console.error("Critical error:", error);
    return json({
      success: false,
      message: "Product update failed",
      errors: [error.message || "Unknown error occurred"]
    });
  }
}

// =================
// React Component
// =================
export default function UpdateProductPage() {
  const { products, shop } = useLoaderData() as LoaderData;
  const actionData = useActionData() as ActionData;
  const submit = useSubmit();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [modalActive, setModalActive] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [formData, setFormData] = useState<FormState>({
    sku: "",
    barcode: "",
    price: "0.00",
    quantity: "0",
    trackQuantity: true,
  });

  useEffect(() => {
    if (actionData) {
      setIsSubmitting(false);
      if (actionData.success) {
        setModalActive(false);
        setSelectedProduct(null);
        setImageFile(null);
        setImagePreview(null);
        // Redirect to product list with shop parameter
        setTimeout(() => navigate(`/app/product_list?shop=${shop}`), 1500);
      }
    }
  }, [actionData, navigate, shop]);

  const handleProductSelect = (product: Product) => {
    setSelectedProduct(product);
    const variant = product.variants.edges[0]?.node;
    const inventoryLevel = variant?.inventoryLevels.edges[0]?.node;
    
    setFormData({
      sku: variant?.sku || "",
      barcode: variant?.barcode || "",
      price: variant?.price || "0.00",
      quantity: inventoryLevel?.available?.toString() || "0",
      trackQuantity: variant?.inventoryItem?.tracked || true,
    });
    setModalActive(true);
  };

  const handleChange = (field: keyof FormState) => (value: string | boolean) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleImageDrop = (acceptedFiles: File[]) => {
    const file = acceptedFiles[0];
    if (file && file.type.startsWith('image/')) {
      setImageFile(file);
      const reader = new FileReader();
      reader.onload = () => setImagePreview(reader.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedProduct) return;
    
    setIsSubmitting(true);
    const form = new FormData();
    
    // Append product IDs
    form.append("productId", selectedProduct.id);
    const variant = selectedProduct.variants.edges[0]?.node;
    form.append("variantId", variant?.id || "");
    form.append("inventoryItemId", variant?.inventoryItem.id || "");
    form.append("inventoryLevelId", variant?.inventoryLevels.edges[0]?.node.id || "");
    
    // Append form fields
    form.append("sku", formData.sku);
    form.append("barcode", formData.barcode);
    form.append("price", formData.price);
    form.append("trackQuantity", formData.trackQuantity.toString());
    form.append("quantity", formData.quantity);
    
    if (imageFile) form.append("image", imageFile);
    
    submit(form, { method: "post" });
  };

  const formatStatus = (status: string) => {
    switch (status) {
      case "ACTIVE":
        return <Badge tone="success">Active</Badge>;
      case "DRAFT":
        return <Badge tone="attention">Draft</Badge>;
      case "ARCHIVED":
        return <Badge tone="warning">Archived</Badge>;
      default:
        return <Badge>{status}</Badge>;
    }
  };

  const formatPrice = (price: string) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(parseFloat(price));
  };

  return (
    <Page
      title="Update Products"
      backAction={{ content: 'Dashboard', url: `/app/dash?shop=${shop}` }}
      primaryAction={{
        content: "Add New Product",
        url: `/app/product_add?shop=${shop}`,
      }}
    >
      <Layout>
        <Layout.Section>
          {actionData && (
            <Banner 
              tone={actionData.success ? "success" : "critical"} 
              title={actionData.message}
              onDismiss={() => {}}
            >
              {actionData.errors && (
                <ul>
                  {actionData.errors.map((error, index) => <li key={index}>{error}</li>)}
                </ul>
              )}
              {actionData.success && (
                <div>
                  <Text as="p">Redirecting to product list...</Text>
                </div>
              )}
            </Banner>
          )}
          
          <Card>
            <ResourceList
              resourceName={{ singular: 'product', plural: 'products' }}
              items={products}
              renderItem={(product) => {
                const { id, title, handle, status, vendor, productType, featuredImage, variants } = product;
                const price = variants.edges[0]?.node.price || "0.00";
                const sku = variants.edges[0]?.node.sku || "";
                const barcode = variants.edges[0]?.node.barcode || "";
                
                const media = (
                  <Thumbnail
                    source={featuredImage?.url || ""}
                    size="medium"
                    alt={featuredImage?.altText || title || "Product image"}
                  />
                );
                
                return (
                  <ResourceItem
                    id={id}
                    media={media}
                    accessibilityLabel={`View details for ${title}`}
                    onClick={() => handleProductSelect(product)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <div>
                        <Text variant="bodyMd" fontWeight="bold" as="h3">
                          {title}
                        </Text>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
                          {formatStatus(status)}
                          <Text variant="bodySm" as="span" tone="subdued">
                            {vendor} • {productType}
                          </Text>
                        </div>
                        <div style={{ marginTop: '4px' }}>
                          <Text variant="bodySm" as="span" tone="subdued">
                            SKU: {sku || "Not set"} • Barcode: {barcode || "Not set"}
                          </Text>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right' }}>
                        <Text variant="headingMd" as="p">
                          {formatPrice(price)}
                        </Text>
                        <Button 
                          variant="plain" 
                          onClick={() => handleProductSelect(product)}
                        >
                          Add Details
                        </Button>
                      </div>
                    </div>
                  </ResourceItem>
                );
              }}
            />
          </Card>
        </Layout.Section>
      </Layout>

      {/* Modal for updating product details */}
      <Modal
        open={modalActive}
        onClose={() => setModalActive(false)}
        title={selectedProduct ? `Update: ${selectedProduct.title}` : "Update Product"}
        primaryAction={{
          content: isSubmitting ? "Saving..." : "Save",
          onAction: () => {
            if (formRef.current) {
              formRef.current.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
            }
          },
          loading: isSubmitting,
          disabled: isSubmitting,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: () => setModalActive(false),
            disabled: isSubmitting,
          },
        ]}
      >
        <Modal.Section>
          <form ref={formRef} onSubmit={handleSubmit}>
            <FormLayout>
              <Grid>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                  <TextField 
                    label="SKU" 
                    value={formData.sku} 
                    onChange={handleChange("sku")} 
                    autoComplete="off" 
                    disabled={isSubmitting} 
                    placeholder="e.g., TSHIRT-BLK-M"
                  />
                </Grid.Cell>
                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                  <TextField 
                    label="Barcode (ISBN, UPC, GTIN, etc.)" 
                    value={formData.barcode} 
                    onChange={handleChange("barcode")} 
                    autoComplete="off" 
                    disabled={isSubmitting} 
                    placeholder="e.g., 036000291452"
                  />
                </Grid.Cell>
              </Grid>
              
              <TextField 
                label="Price" 
                type="number" 
                step={0.01} 
                min={0} 
                value={formData.price} 
                onChange={handleChange("price")} 
                prefix="$" 
                autoComplete="off" 
                disabled={isSubmitting} 
                requiredIndicator
              />
              
              <Checkbox
                label="Track quantity"
                checked={formData.trackQuantity}
                onChange={handleChange("trackQuantity")}
                disabled={isSubmitting}
              />
              
              {formData.trackQuantity && (
                <TextField 
                  label="Quantity" 
                  type="number" 
                  min={0} 
                  value={formData.quantity} 
                  onChange={handleChange("quantity")} 
                  autoComplete="off" 
                  disabled={isSubmitting} 
                />
              )}
              
              <Text as="h3" variant="headingSm">Product Image</Text>
              {imageFile ? (
                <InlineStack align="center">
                  <Thumbnail size="large" source={imagePreview || ""} alt={selectedProduct?.title || "Product image"} />
                  <div>
                    <Button onClick={() => { setImageFile(null); setImagePreview(null); }}>
                      Remove
                    </Button>
                  </div>
                </InlineStack>
              ) : (
                <DropZone onDrop={handleImageDrop} accept="image/*">
                  <DropZone.FileUpload />
                </DropZone>
              )}
              
              <div style={{ display: 'none' }}>
                <Button submit>Save</Button>
              </div>
            </FormLayout>
          </form>
        </Modal.Section>
      </Modal>
    </Page>
  );
}