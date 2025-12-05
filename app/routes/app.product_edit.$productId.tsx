import type { LoaderFunctionArgs, ActionFunctionArgs } from "@remix-run/node";
import { json } from "@remix-run/node";
import { useLoaderData, useSubmit, useActionData, useNavigate, useParams } from "react-router";
import {
  Page,
  Card,
  TextField,
  Select,
  Button,
  Text,
  InlineStack,
  BlockStack,
  Banner,
  Thumbnail,
  Grid,
  Divider,
  Layout,
  Box,
  Icon,
  Modal,
  Checkbox,
} from "@shopify/polaris";
import { useState, useEffect, useRef } from "react";
import { authenticate } from "../shopify.server";
import { PlusCircleIcon, DeleteIcon, EditIcon } from "@shopify/polaris-icons";

const GET_COLLECTIONS = `
  query GetCollections {
    collections(first: 50) {
      edges {
        node {
          id
          title
        }
      }
    }
  }
`;

const GET_PRODUCT = `
  query GetProduct($id: ID!) {
    product(id: $id) {
      id
      title
      descriptionHtml
      productType
      vendor
      tags
      status
      options {
        id
        name
        values
      }
      variants(first: 50) {
        edges {
          node {
            id
            title
            selectedOptions {
              name
              value
            }
            price
            compareAtPrice
            sku
            barcode
            inventoryQuantity
            inventoryPolicy
            taxable
          }
        }
      }
      media(first: 50) {
        edges {
          node {
            ... on MediaImage {
              id
              image {
                url
                altText
              }
            }
          }
        }
      }
      collections(first: 10) {
        edges {
          node {
            id
            title
          }
        }
      }
    }
  }
`;

const UPDATE_PRODUCT = `
  mutation productUpdate($input: ProductInput!) {
    productUpdate(input: $input) {
      product {
        id
        title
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

const ADD_MEDIA_TO_PRODUCT = `
  mutation productCreateMedia($productId: ID!, $media: [CreateMediaInput!]!) {
    productCreateMedia(productId: $productId, media: $media) {
      media {
        ... on MediaImage {
          id
          image {
            url
            altText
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

const DELETE_MEDIA = `
  mutation productDeleteMedia($productId: ID!, $mediaIds: [ID!]!) {
    productDeleteMedia(productId: $productId, mediaIds: $mediaIds) {
      deletedMediaIds
      userErrors {
        field
        message
      }
    }
  }
`;

const ADD_TO_COLLECTION = `
  mutation collectionAddProducts($id: ID!, $productIds: [ID!]!) {
    collectionAddProducts(id: $id, productIds: $productIds) {
      userErrors {
        field
        message
      }
    }
  }
`;

const REMOVE_FROM_COLLECTION = `
  mutation collectionRemoveProducts($id: ID!, $productIds: [ID!]!) {
    collectionRemoveProducts(id: $id, productIds: $productIds) {
      userErrors {
        field
        message
      }
    }
  }
`;

/* ============= Helper Functions ============= */
function convertGoogleDriveFileUrl(shareableUrl: string): string {
  const fileMatch = shareableUrl.match(/\/file\/d\/([a-zA-Z0-9_-]+)/) || shareableUrl.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (fileMatch) {
    const fileId = fileMatch[1];
    return `https://drive.google.com/uc?export=view&id=${fileId}`;
  }
  if (shareableUrl.includes("drive.google.com/uc")) return shareableUrl;
  throw new Error("Invalid Google Drive URL format");
}

async function validateImageUrl(url: string): Promise<boolean> {
  try {
    const res = await fetch(url, { method: "HEAD" });
    const type = res.headers.get("content-type");
    return res.ok && type?.startsWith("image/");
  } catch {
    return false;
  }
}

/* ============= Types ============= */
interface ProductVariant {
  id: string;
  option1: string;
  option2: string;
  option3: string;
  price: string;
  compareAtPrice: string;
  sku: string;
  barcode: string;
  inventoryQuantity: string;
  inventoryManagement: boolean;
  requiresShipping: boolean;
  taxable: boolean;
  weight: string;
  weightUnit: string;
}

interface ProductOption {
  id: string;
  name: string;
  values: string[];
}

interface DriveUrlField {
  id: string;
  urls: string;
}

interface ProductImage {
  id: string;
  url: string;
  altText: string;
  selected: boolean;
  markedForDeletion?: boolean;
}

/* ============= Loader ============= */
export async function loader({ request, params }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const { productId } = params;
  
  // Default return values
  const defaultReturn = {
    product: {
      id: "",
      title: "",
      description: "",
      productType: "",
      vendor: "",
      tags: "",
      status: "draft",
      collectionId: ""
    },
    options: [],
    variants: [],
    images: [],
    collections: [],
    hasVariants: false
  };
  
  if (!productId) {
    return json({ 
      ...defaultReturn,
      error: "Product ID is required"
    }, { status: 400 });
  }

  try {
    // Get collections first
    let collections = [];
    try {
      const collectionsResp = await admin.graphql(GET_COLLECTIONS);
      const collectionsJson = await collectionsResp.json();
      collections = collectionsJson.data?.collections?.edges?.map((c: any) => ({
        label: c.node.title,
        value: c.node.id,
      })) || [];
    } catch (collectionsError) {
      console.error("Error loading collections:", collectionsError);
    }

    // Try to get product details
    let product = null;
    let options = [];
    let variants = [];
    let images = [];
    let collectionId = "";
    let hasVariants = false;
    
    try {
      // Get basic product info via GraphQL
      const productResp = await admin.graphql(GET_PRODUCT, {
        variables: { id: productId }
      });
      const productJson = await productResp.json();
      
      if (productJson.data?.product) {
        product = productJson.data.product;
        
        // Check if product has options (which indicates it has variants)
        // A product has variants if it has options with values
        hasVariants = product.options && product.options.length > 0 && 
                     product.options.some((opt: any) => opt.values && opt.values.length > 0);
        
        // Extract options safely
        options = product.options?.map((opt: any) => ({
          id: opt.id,
          name: opt.name,
          values: opt.values || []
        })) || [];

        // Extract images safely
        images = product.media?.edges?.map((m: any) => ({
          id: m.node.id,
          url: m.node.image?.url || '',
          altText: m.node.image?.altText || '',
          selected: false,
          markedForDeletion: false
        })) || [];

        // Get the first collection ID if product is in any collection
        collectionId = product.collections?.edges?.length > 0 
          ? product.collections.edges[0].node.id 
          : '';
      }
    } catch (productError) {
      console.error("Error loading product:", productError);
      return json({ 
        ...defaultReturn,
        collections,
        error: "Error loading product: " + productError.message
      }, { status: 500 });
    }
    
    if (!product) {
      return json({ 
        ...defaultReturn,
        collections,
        error: "Product not found"
      }, { status: 404 });
    }

    // Get detailed variant information via REST API (includes weight)
    try {
      const headers: HeadersInit = {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": session.accessToken || "",
      };

      const variantResponse = await fetch(`https://${session.shop}/admin/api/2024-01/products/${productId.split('/').pop()}/variants.json`, {
        method: "GET",
        headers,
      });

      if (variantResponse.ok) {
        const variantData = await variantResponse.json();
        
        if (variantData.variants) {
          // Map REST API variant data to our format
          variants = variantData.variants.map((v: any) => {
            // Find matching option names from GraphQL data
            const option1 = options[0] ? v.option1 || '' : '';
            const option2 = options[1] ? v.option2 || '' : '';
            const option3 = options[2] ? v.option3 || '' : '';
            
            return {
              id: v.admin_graphql_api_id,
              option1,
              option2,
              option3,
              price: v.price || '0.00',
              compareAtPrice: v.compare_at_price || '',
              sku: v.sku || '',
              barcode: v.barcode || '',
              inventoryQuantity: v.inventory_quantity?.toString() || '0',
              inventoryManagement: v.inventory_management === 'shopify',
              requiresShipping: v.requires_shipping !== false,
              taxable: v.taxable !== false,
              weight: v.weight?.toString() || '0',
              weightUnit: v.weight_unit || 'kg',
            };
          });
        }
      } else {
        console.error("Failed to fetch variants via REST API");
        // Fallback to GraphQL variant data
        variants = product.variants?.edges?.map((v: any) => {
          const selectedOptions = v.node.selectedOptions || [];
          const option1 = selectedOptions.find((o: any) => o.name === options[0]?.name)?.value || '';
          const option2 = selectedOptions.find((o: any) => o.name === options[1]?.name)?.value || '';
          const option3 = selectedOptions.find((o: any) => o.name === options[2]?.name)?.value || '';
          
          return {
            id: v.node.id,
            option1,
            option2,
            option3,
            price: v.node.price || '0.00',
            compareAtPrice: v.node.compareAtPrice || '',
            sku: v.node.sku || '',
            barcode: v.node.barcode || '',
            inventoryQuantity: v.node.inventoryQuantity?.toString() || '0',
            inventoryManagement: v.node.inventoryPolicy === 'DENY',
            requiresShipping: true,
            taxable: v.node.taxable || false,
            weight: '0', // Default since not available in GraphQL
            weightUnit: 'kg', // Default since not available in GraphQL
          };
        }) || [];
      }
    } catch (variantError) {
      console.error("Error loading variants:", variantError);
      // Fallback to GraphQL variant data
      variants = product.variants?.edges?.map((v: any) => {
        const selectedOptions = v.node.selectedOptions || [];
        const option1 = selectedOptions.find((o: any) => o.name === options[0]?.name)?.value || '';
        const option2 = selectedOptions.find((o: any) => o.name === options[1]?.name)?.value || '';
        const option3 = selectedOptions.find((o: any) => o.name === options[2]?.name)?.value || '';
        
        return {
          id: v.node.id,
          option1,
          option2,
          option3,
          price: v.node.price || '0.00',
          compareAtPrice: v.node.compareAtPrice || '',
          sku: v.node.sku || '',
          barcode: v.node.barcode || '',
          inventoryQuantity: v.node.inventoryQuantity?.toString() || '0',
          inventoryManagement: v.node.inventoryPolicy === 'DENY',
          requiresShipping: true,
          taxable: v.node.taxable || false,
          weight: '0', // Default since not available in GraphQL
          weightUnit: 'kg', // Default since not available in GraphQL
        };
      }) || [];
    }

    return json({
      product: {
        id: product.id,
        title: product.title || '',
        description: product.descriptionHtml || '',
        productType: product.productType || '',
        vendor: product.vendor || '',
        tags: product.tags || '',
        status: product.status || 'draft',
        collectionId
      },
      options,
      variants,
      images,
      collections,
      hasVariants
    });
  } catch (error) {
    console.error("Unexpected error:", error);
    return json({ 
      ...defaultReturn,
      error: "Unexpected error: " + error.message
    }, { status: 500 });
  }
}

/* ============= Action ============= */
export async function action({ request, params }: ActionFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const { productId } = params;
  
  if (!productId) {
    return json({ success: false, message: "Product ID is required" });
  }

  try {
    const formData = await request.formData();
    const title = (formData.get("title") as string) ?? "";
    if (!title.trim()) return json({ success: false, message: "Title required" });

    // Parse options and variants from form data
    const options: ProductOption[] = [];
    const variants: ProductVariant[] = [];
    
    // Extract options
    let optionIndex = 0;
    while (formData.get(`options[${optionIndex}].name`)) {
      const name = formData.get(`options[${optionIndex}].name`) as string;
      const valuesString = formData.get(`options[${optionIndex}].values`) as string;
      if (name && valuesString) {
        options.push({
          id: `option-${optionIndex}`,
          name,
          values: valuesString.split(',').map(v => v.trim()).filter(v => v)
        });
      }
      optionIndex++;
    }

    // Extract variants
    let variantIndex = 0;
    while (formData.get(`variants[${variantIndex}].price`)) {
      const variantId = formData.get(`variants[${variantIndex}].id`) as string;
      variants.push({
        id: variantId || `variant-${variantIndex}`,
        option1: (formData.get(`variants[${variantIndex}].option1`) as string) || '',
        option2: (formData.get(`variants[${variantIndex}].option2`) as string) || '',
        option3: (formData.get(`variants[${variantIndex}].option3`) as string) || '',
        price: (formData.get(`variants[${variantIndex}].price`) as string) || '0.00',
        compareAtPrice: (formData.get(`variants[${variantIndex}].compareAtPrice`) as string) || '',
        sku: (formData.get(`variants[${variantIndex}].sku`) as string) || '',
        barcode: (formData.get(`variants[${variantIndex}].barcode`) as string) || '',
        inventoryQuantity: (formData.get(`variants[${variantIndex}].inventoryQuantity`) as string) || '0',
        inventoryManagement: formData.get(`variants[${variantIndex}].inventoryManagement`) === 'true',
        requiresShipping: formData.get(`variants[${variantIndex}].requiresShipping`) !== 'false',
        taxable: formData.get(`variants[${variantIndex}].taxable`) !== 'false',
        weight: (formData.get(`variants[${variantIndex}].weight`) as string) || '0',
        weightUnit: (formData.get(`variants[${variantIndex}].weightUnit`) as string) || 'kg',
      });
      variantIndex++;
    }

    const productPayload: any = {
      id: productId,
      product: {
        title: title.trim(),
        body_html: (formData.get("description") as string) ?? "",
        product_type: formData.get("productType") || undefined,
        vendor: formData.get("vendor") || undefined,
        tags: formData.get("tags") || undefined,
        status: formData.get("status") || "draft",
      }
    };

    // Add options to payload
    if (options.length > 0) {
      productPayload.product.options = options.map(opt => ({
        name: opt.name,
        values: opt.values
      }));
    }

    // Add variants to payload
    if (variants.length > 0) {
      productPayload.product.variants = variants.map(variant => ({
        id: variant.id.startsWith('gid://') ? variant.id : undefined,
        option1: variant.option1 || undefined,
        option2: variant.option2 || undefined,
        option3: variant.option3 || undefined,
        price: variant.price,
        compare_at_price: variant.compareAtPrice || undefined,
        sku: variant.sku || undefined,
        barcode: variant.barcode || undefined,
        inventory_management: variant.inventoryManagement ? "shopify" : null,
        inventory_quantity: variant.inventoryManagement ? parseInt(variant.inventoryQuantity, 10) : undefined,
        requires_shipping: variant.requiresShipping,
        taxable: variant.taxable,
        weight: parseFloat(variant.weight),
        weight_unit: variant.weightUnit,
      }));
    } else {
      // Default variant if no variants provided - use the main product price
      productPayload.product.variants = [
        {
          price: (formData.get("price") as string) || "0.00",
          compare_at_price: formData.get("compareAtPrice") || undefined,
          sku: formData.get("sku") || undefined,
          barcode: formData.get("barcode") || undefined,
          inventory_management: formData.get("trackQuantity") === "true" ? "shopify" : null,
          inventory_quantity:
            formData.get("trackQuantity") === "true"
              ? parseInt((formData.get("quantity") as string) ?? "0", 10)
              : undefined,
          requires_shipping: formData.get("requiresShipping") === "true",
          taxable: formData.get("taxable") === "true",
          weight: parseFloat((formData.get("weight") as string) || "0"),
          weight_unit: (formData.get("weightUnit") as string) || "kg",
        },
      ];
    }

    // Update product via REST
    const headers: HeadersInit = {
      "Content-Type": "application/json",
      "X-Shopify-Access-Token": session.accessToken || "",
    };

    const response = await fetch(`https://${session.shop}/admin/api/2024-01/products/${productId.split('/').pop()}.json`, {
      method: "PUT",
      headers,
      body: JSON.stringify(productPayload),
    });

    const result = await response.json();
    if (!response.ok || !result.product?.id)
      throw new Error(result.errors || "Shopify product update failed");

    const productIdNum = result.product.id;
    const productGID = result.product.admin_graphql_api_id
      ? result.product.admin_graphql_api_id
      : `gid://shopify/Product/${productIdNum}`;

    /* ============= Handle Existing Images ============= */
    // Delete images marked for deletion
    let imageIndex = 0;
    const imagesToDelete: string[] = [];
    
    while (formData.get(`images[${imageIndex}].id`)) {
      const imageId = formData.get(`images[${imageIndex}].id`) as string;
      const shouldDelete = formData.get(`images[${imageIndex}].delete`) === "true";
      
      if (shouldDelete) {
        imagesToDelete.push(imageId);
      }
      
      imageIndex++;
    }
    
    // Delete images in batches if there are any to delete
    if (imagesToDelete.length > 0) {
      try {
        await admin.graphql(DELETE_MEDIA, {
          variables: {
            productId: productGID,
            mediaIds: imagesToDelete
          }
        });
      } catch (error) {
        console.error("Error deleting images:", error);
      }
    }

    /* ============= Add Images from Google Drive URLs ============= */
    let attached = 0;
    let driveUrlIndex = 0;
    const allImageUrls: string[] = [];

    // Collect all Google Drive URLs from all fields
    while (formData.get(`driveUrls[${driveUrlIndex}]`)) {
      const urlsField = formData.get(`driveUrls[${driveUrlIndex}]`) as string;
      if (urlsField.trim()) {
        const urls = urlsField.split("\n").map((s) => s.trim()).filter(Boolean);
        allImageUrls.push(...urls);
      }
      driveUrlIndex++;
    }

    // Process all collected URLs
    for (const url of allImageUrls) {
      try {
        const direct = convertGoogleDriveFileUrl(url);
        const valid = await validateImageUrl(direct);
        if (!valid) {
          console.warn(`Invalid image URL skipped: ${url}`);
          continue;
        }
        
        const addMedia = await admin.graphql(ADD_MEDIA_TO_PRODUCT, {
          variables: {
            productId: productGID,
            media: [{ alt: title, mediaContentType: "IMAGE", originalSource: direct }],
          },
        });
        
        const resMedia = await addMedia.json();
        if (!resMedia.data?.productCreateMedia?.userErrors?.length) {
          attached++;
        } else {
          console.warn("User errors adding media:", resMedia.data.productCreateMedia.userErrors);
        }
      } catch (er) {
        console.warn("Bad image skipped", er, "URL:", url);
      }
    }

    /* ============= Update Collection ============= */
    const collectionId = formData.get("collection") as string | undefined;
    const originalCollectionId = formData.get("originalCollectionId") as string | undefined;
    
    // If collection changed, remove from old and add to new
    if (collectionId !== originalCollectionId) {
      if (originalCollectionId) {
        await admin.graphql(REMOVE_FROM_COLLECTION, {
          variables: { id: originalCollectionId, productIds: [productGID] },
        });
      }
      
      if (collectionId) {
        await admin.graphql(ADD_TO_COLLECTION, {
          variables: { id: collectionId, productIds: [productGID] },
        });
      }
    }

    return json({
      success: true,
      message: `✅ Product updated successfully with ${attached} new image(s) and ${variants.length || 1} variant(s)!`,
      productId: productGID,
    });
  } catch (e: any) {
    console.error("Error updating product:", e);
    return json({ success: false, message: e.message });
  }
}

/* ============= React Component ============= */
export default function EditProductPage() {
  const loaderData = useLoaderData<{
    product?: {
      id: string;
      title: string;
      description: string;
      productType: string;
      vendor: string;
      tags: string;
      status: string;
      collectionId: string;
    };
    options: ProductOption[];
    variants: ProductVariant[];
    images: ProductImage[];
    collections: { label: string; value: string }[];
    hasVariants: boolean;
    error?: string;
  }>();
  
  // Check if there's an error or if product data is missing
  if (loaderData.error || !loaderData.product) {
    return (
      <Page
        title="Edit Product"
        breadcrumbs={[{ content: "Products", onAction: () => navigate("/app/product_list") }]}
      >
        <Layout>
          <Layout.Section>
            <Banner tone="critical" title="Error">
              <p>{loaderData.error || "Failed to load product data"}</p>
            </Banner>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }
  
  const { product, options, variants, images, collections, hasVariants } = loaderData;
  
  const submit = useSubmit();
  const actionData = useActionData<any>();
  const navigate = useNavigate();
  const formRef = useRef<HTMLFormElement>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // State for multiple Google Drive URL fields
  const [driveUrlFields, setDriveUrlFields] = useState<DriveUrlField[]>([
    { id: 'drive-0', urls: '' }
  ]);
  
  // State for options and variants - only initialize if product has variants
  const [productOptions, setProductOptions] = useState<ProductOption[]>(hasVariants ? options : []);
  const [productVariants, setProductVariants] = useState<ProductVariant[]>(hasVariants ? variants : []);
  
  // State for images
  const [productImages, setProductImages] = useState<ProductImage[]>(images);
  const [deleteImageModal, setDeleteImageModal] = useState<{ open: boolean; image: ProductImage | null }>({
    open: false,
    image: null
  });

  // Initialize form data with values from the first variant or defaults
  const firstVariant = variants.length > 0 ? variants[0] : null;
  
  const [formData, setFormData] = useState({
    title: product.title,
    description: product.description,
    productType: product.productType,
    vendor: product.vendor,
    collection: product.collectionId,
    originalCollectionId: product.collectionId,
    price: firstVariant?.price || "0.00",
    compareAtPrice: firstVariant?.compareAtPrice || "",
    sku: firstVariant?.sku || "",
    barcode: firstVariant?.barcode || "",
    tags: product.tags,
    quantity: firstVariant?.inventoryQuantity || "0",
    trackQuantity: firstVariant?.inventoryManagement?.toString() || "false",
    requiresShipping: firstVariant?.requiresShipping?.toString() || "true",
    taxable: firstVariant?.taxable?.toString() || "true",
    status: product.status,
    weight: firstVariant?.weight || "0",
    weightUnit: firstVariant?.weightUnit || "kg",
  });

  // Generate variants when options change - only if product has variants
  useEffect(() => {
    if (!hasVariants || productOptions.length === 0) {
      setProductVariants([]);
      return;
    }

    const generateVariants = () => {
      const values = productOptions.map(opt => opt.values);
      const combinations: string[][] = [];

      function generateCombinations(current: string[], depth: number) {
        if (depth === values.length) {
          combinations.push([...current]);
          return;
        }
        for (let i = 0; i < values[depth].length; i++) {
          current[depth] = values[depth][i];
          generateCombinations(current, depth + 1);
        }
      }

      generateCombinations([], 0);

      // Try to match existing variants with new combinations
      const newVariants = combinations.map((combination) => {
        // Find matching existing variant
        const existingVariant = productVariants.find(v => 
          v.option1 === combination[0] && 
          v.option2 === combination[1] && 
          v.option3 === combination[2]
        );
        
        if (existingVariant) {
          return existingVariant;
        }
        
        // Create new variant with default values
        return {
          id: `variant-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
          option1: combination[0] || '',
          option2: combination[1] || '',
          option3: combination[2] || '',
          price: formData.price, // Use main product price as default for variants
          compareAtPrice: formData.compareAtPrice,
          sku: '',
          barcode: '',
          inventoryQuantity: formData.quantity,
          inventoryManagement: formData.trackQuantity === 'true',
          requiresShipping: formData.requiresShipping === 'true',
          taxable: formData.taxable === 'true',
          weight: formData.weight,
          weightUnit: formData.weightUnit,
        };
      });

      setProductVariants(newVariants);
    };

    generateVariants();
  }, [productOptions, formData.price, formData.compareAtPrice, formData.quantity, formData.trackQuantity, formData.requiresShipping, formData.taxable, formData.weight, formData.weightUnit, hasVariants]);

  const handle = (f: keyof typeof formData) => (v: string) =>
    setFormData((p) => ({ ...p, [f]: v }));

  // Drive URL field management
  const addDriveUrlField = () => {
    const newField: DriveUrlField = {
      id: `drive-${Date.now()}`,
      urls: ''
    };
    setDriveUrlFields([...driveUrlFields, newField]);
  };

  const updateDriveUrlField = (id: string, urls: string) => {
    setDriveUrlFields(fields => 
      fields.map(field => 
        field.id === id ? { ...field, urls } : field
      )
    );
  };

  const removeDriveUrlField = (id: string) => {
    if (driveUrlFields.length > 1) {
      setDriveUrlFields(fields => fields.filter(field => field.id !== id));
    }
  };

  // Image management functions
  const openDeleteImageModal = (image: ProductImage) => {
    setDeleteImageModal({ open: true, image });
  };

  const closeDeleteImageModal = () => {
    setDeleteImageModal({ open: false, image: null });
  };

  const deleteImage = () => {
    if (deleteImageModal.image) {
      // Mark the image for deletion in the form data
      const updatedImages = productImages.map(img => 
        img.id === deleteImageModal.image?.id 
          ? { ...img, markedForDeletion: true }
          : img
      );
      setProductImages(updatedImages);
    }
    closeDeleteImageModal();
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    const fd = new FormData();
    
    // Add basic form data
    Object.entries(formData).forEach(([k, v]) => fd.append(k, v));
    
    // Add drive URLs
    driveUrlFields.forEach((field, index) => {
      if (field.urls.trim()) {
        fd.append(`driveUrls[${index}]`, field.urls);
      }
    });
    
    // Add options and variants only if product has variants
    if (hasVariants) {
      // Add options
      productOptions.forEach((option, index) => {
        fd.append(`options[${index}].name`, option.name);
        fd.append(`options[${index}].values`, option.values.join(','));
      });
      
      // Add variants
      productVariants.forEach((variant, index) => {
        Object.entries(variant).forEach(([key, value]) => {
          if (key !== 'id') {
            fd.append(`variants[${index}].${key}`, value.toString());
          } else {
            fd.append(`variants[${index}].id`, value.toString());
          }
        });
      });
    }
    
    // Add images (including those marked for deletion)
    productImages.forEach((image, index) => {
      fd.append(`images[${index}].id`, image.id);
      fd.append(`images[${index}].altText`, image.altText);
      fd.append(`images[${index}].delete`, image.markedForDeletion ? "true" : "false");
    });
    
    submit(fd, { method: "post" });
  };

  // Option management functions - only if product has variants
  const addOption = () => {
    const newOption: ProductOption = {
      id: `option-${Date.now()}`,
      name: '',
      values: ['']
    };
    setProductOptions([...productOptions, newOption]);
  };

  const updateOption = (index: number, field: 'name' | 'values', value: string | string[]) => {
    const newOptions = [...productOptions];
    if (field === 'name') {
      newOptions[index].name = value as string;
    } else {
      newOptions[index].values = value as string[];
    }
    setProductOptions(newOptions);
  };

  const removeOption = (index: number) => {
    const newOptions = productOptions.filter((_, i) => i !== index);
    setProductOptions(newOptions);
  };

  const addOptionValue = (optionIndex: number) => {
    const newOptions = [...productOptions];
    newOptions[optionIndex].values.push('');
    setProductOptions(newOptions);
  };

  const updateOptionValue = (optionIndex: number, valueIndex: number, value: string) => {
    const newOptions = [...productOptions];
    newOptions[optionIndex].values[valueIndex] = value;
    setProductOptions(newOptions);
  };

  const removeOptionValue = (optionIndex: number, valueIndex: number) => {
    const newOptions = [...productOptions];
    newOptions[optionIndex].values = newOptions[optionIndex].values.filter((_, i) => i !== valueIndex);
    setProductOptions(newOptions);
  };

  // Variant management functions - only if product has variants
  const updateVariant = (index: number, field: keyof ProductVariant, value: string) => {
    const newVariants = [...productVariants];
    newVariants[index] = { ...newVariants[index], [field]: value };
    setProductVariants(newVariants);
  };

  useEffect(() => {
    if (actionData?.success) setTimeout(() => navigate("/app/product_list"), 2000);
  }, [actionData]);

  return (
    <Page
      title="Edit Product"
      breadcrumbs={[{ content: "Products", onAction: () => navigate("/app/product_list") }]}
    >
      <Layout>
        <Layout.Section>
          {actionData && (
            <Banner tone={actionData.success ? "success" : "critical"} title={actionData.message} />
          )}
          <Card>
            <form ref={formRef} onSubmit={handleSubmit}>
              <BlockStack gap="400">
                {/* Basic Information */}
                <Text variant="headingMd" as="h2">Basic Information</Text>
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <TextField
                      label="Title"
                      value={formData.title}
                      onChange={handle("title")}
                      autoComplete="off"
                      requiredIndicator
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <Select
                      label="Status"
                      options={[
                        { label: "Draft", value: "draft" },
                        { label: "Active", value: "active" },
                      ]}
                      value={formData.status}
                      onChange={handle("status")}
                    />
                  </Grid.Cell>
                </Grid>

                <TextField
                  label="Description"
                  multiline={4}
                  value={formData.description}
                  onChange={handle("description")}
                  autoComplete="off"
                />

                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <TextField
                      label="Product Type"
                      value={formData.productType}
                      onChange={handle("productType")}
                      autoComplete="off"
                      helpText="e.g., Shirt, Electronics, Book"
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <TextField
                      label="Vendor"
                      value={formData.vendor}
                      onChange={handle("vendor")}
                      autoComplete="off"
                    />
                  </Grid.Cell>
                </Grid>

                {/* Product Price Section - Always show */}
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <TextField
                      label="Price"
                      type="number"
                      prefix="$"
                      step={0.01}
                      value={formData.price}
                      onChange={handle("price")}
                      autoComplete="off"
                      requiredIndicator
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <TextField
                      label="Compare at price"
                      type="number"
                      prefix="$"
                      step={0.01}
                      value={formData.compareAtPrice}
                      onChange={handle("compareAtPrice")}
                      autoComplete="off"
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <TextField
                      label="SKU"
                      value={formData.sku}
                      onChange={handle("sku")}
                      autoComplete="off"
                    />
                  </Grid.Cell>
                </Grid>

                <TextField
                  label="Tags"
                  value={formData.tags}
                  onChange={handle("tags")}
                  autoComplete="off"
                  helpText="Separate tags with commas"
                />

                {/* Inventory & Shipping - Always show */}
                <Text variant="headingSm" as="h3">Inventory & Shipping</Text>
                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <TextField
                      label="Quantity"
                      type="number"
                      value={formData.quantity}
                      onChange={handle("quantity")}
                      autoComplete="off"
                      disabled={formData.trackQuantity !== 'true'}
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <Select
                      label="Track quantity"
                      options={[
                        { label: "Don't track quantity", value: "false" },
                        { label: "Track quantity", value: "true" },
                      ]}
                      value={formData.trackQuantity}
                      onChange={handle("trackQuantity")}
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                    <TextField
                      label="Barcode"
                      value={formData.barcode}
                      onChange={handle("barcode")}
                      autoComplete="off"
                    />
                  </Grid.Cell>
                </Grid>

                <Grid>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <Select
                      label="Requires shipping"
                      options={[
                        { label: "Yes", value: "true" },
                        { label: "No", value: "false" },
                      ]}
                      value={formData.requiresShipping}
                      onChange={handle("requiresShipping")}
                    />
                  </Grid.Cell>
                  <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                    <Select
                      label="Taxable"
                      options={[
                        { label: "Yes", value: "true" },
                        { label: "No", value: "false" },
                      ]}
                      value={formData.taxable}
                      onChange={handle("taxable")}
                    />
                  </Grid.Cell>
                </Grid>

                {/* Weight - Show only if no variants */}
                {!hasVariants && (
                  <Grid>
                    <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 6, lg: 6, xl: 6 }}>
                      <InlineStack align="end" blockAlign="center">
                        <Box width="60%">
                          <TextField
                            label="Weight"
                            type="number"
                            value={formData.weight}
                            onChange={handle("weight")}
                            autoComplete="off"
                          />
                        </Box>
                        <Box width="40%">
                          <Select
                            label="Weight unit"
                            labelHidden
                            options={[
                              { label: "kg", value: "kg" },
                              { label: "g", value: "g" },
                              { label: "lb", value: "lb" },
                              { label: "oz", value: "oz" },
                            ]}
                            value={formData.weightUnit}
                            onChange={handle("weightUnit")}
                          />
                        </Box>
                      </InlineStack>
                    </Grid.Cell>
                  </Grid>
                )}

                {/* Variants Section - Only show if has variants */}
                {hasVariants && (
                  <>
                    <Text variant="headingMd" as="h2">Variants</Text>
                    <Banner tone="info">
                      Add options like size or color to create variants for this product. Each combination of options will create a separate variant.
                    </Banner>

                    {/* Options Management */}
                    <BlockStack gap="300">
                      <InlineStack align="space-between">
                        <Text variant="headingSm" as="h3">Options</Text>
                        <Button onClick={addOption} icon={PlusCircleIcon}>
                          Add option
                        </Button>
                      </InlineStack>

                      {productOptions.map((option, optionIndex) => (
                        <Card key={option.id} padding="300">
                          <BlockStack gap="300">
                            <InlineStack align="space-between">
                              <Box width="100%">
                                <TextField
                                  label="Option name"
                                  value={option.name}
                                  onChange={(value) => updateOption(optionIndex, 'name', value)}
                                  placeholder="e.g., Size, Color, Material"
                                  autoComplete="off"
                                />
                              </Box>
                              <Button
                                destructive
                                onClick={() => removeOption(optionIndex)}
                                icon={DeleteIcon}
                              />
                            </InlineStack>

                            <BlockStack gap="200">
                              <Text variant="bodyMd" as="p">Option values</Text>
                              {option.values.map((value, valueIndex) => (
                                <InlineStack key={valueIndex} align="center" blockAlign="center">
                                  <Box width="100%">
                                    <TextField
                                      value={value}
                                      onChange={(newValue) => updateOptionValue(optionIndex, valueIndex, newValue)}
                                      placeholder="Enter option value"
                                      autoComplete="off"
                                    />
                                  </Box>
                                  <Button
                                    destructive
                                    onClick={() => removeOptionValue(optionIndex, valueIndex)}
                                    icon={DeleteIcon}
                                    disabled={option.values.length <= 1}
                                  />
                                </InlineStack>
                              ))}
                              <Button onClick={() => addOptionValue(optionIndex)}>
                                Add value
                              </Button>
                            </BlockStack>
                          </BlockStack>
                        </Card>
                      ))}
                    </BlockStack>

                    {/* Variants Preview/Management */}
                    {productVariants.length > 0 && (
                      <BlockStack gap="300">
                        <Text variant="headingSm" as="h3">
                          Variants ({productVariants.length} total)
                        </Text>
                        <Banner tone="info">
                          Each variant can have unique pricing, inventory, and shipping settings.
                        </Banner>

                        {productVariants.map((variant, variantIndex) => (
                          <Card key={variant.id} padding="400">
                            <BlockStack gap="400">
                              <InlineStack align="space-between">
                                <Text variant="bodyLg" as="p" fontWeight="bold">
                                  {[variant.option1, variant.option2, variant.option3]
                                    .filter(Boolean)
                                    .join(' / ') || 'Default variant'}
                                </Text>
                              </InlineStack>

                              <Grid>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <TextField
                                    label="Price"
                                    type="number"
                                    prefix="$"
                                    step={0.01}
                                    value={variant.price}
                                    onChange={(value) => updateVariant(variantIndex, 'price', value)}
                                    autoComplete="off"
                                    requiredIndicator
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <TextField
                                    label="Compare at price"
                                    type="number"
                                    prefix="$"
                                    step={0.01}
                                    value={variant.compareAtPrice}
                                    onChange={(value) => updateVariant(variantIndex, 'compareAtPrice', value)}
                                    autoComplete="off"
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <TextField
                                    label="SKU"
                                    value={variant.sku}
                                    onChange={(value) => updateVariant(variantIndex, 'sku', value)}
                                    autoComplete="off"
                                  />
                                </Grid.Cell>
                                
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <TextField
                                    label="Barcode"
                                    value={variant.barcode}
                                    onChange={(value) => updateVariant(variantIndex, 'barcode', value)}
                                    autoComplete="off"
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <TextField
                                    label="Quantity"
                                    type="number"
                                    value={variant.inventoryQuantity}
                                    onChange={(value) => updateVariant(variantIndex, 'inventoryQuantity', value)}
                                    autoComplete="off"
                                    disabled={!variant.inventoryManagement}
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <Select
                                    label="Track quantity"
                                    options={[
                                      { label: "Don't track quantity", value: "false" },
                                      { label: "Track quantity", value: "true" },
                                    ]}
                                    value={variant.inventoryManagement.toString()}
                                    onChange={(value) => updateVariant(variantIndex, 'inventoryManagement', value)}
                                  />
                                </Grid.Cell>

                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <Select
                                    label="Requires shipping"
                                    options={[
                                      { label: "Yes", value: "true" },
                                      { label: "No", value: "false" },
                                    ]}
                                    value={variant.requiresShipping.toString()}
                                    onChange={(value) => updateVariant(variantIndex, 'requiresShipping', value)}
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <Select
                                    label="Taxable"
                                    options={[
                                      { label: "Yes", value: "true" },
                                      { label: "No", value: "false" },
                                    ]}
                                    value={variant.taxable.toString()}
                                    onChange={(value) => updateVariant(variantIndex, 'taxable', value)}
                                  />
                                </Grid.Cell>
                                <Grid.Cell columnSpan={{ xs: 6, sm: 6, md: 4, lg: 4, xl: 4 }}>
                                  <InlineStack align="end" blockAlign="center">
                                    <Box width="60%">
                                      <TextField
                                        label="Weight"
                                        type="number"
                                        value={variant.weight}
                                        onChange={(value) => updateVariant(variantIndex, 'weight', value)}
                                        autoComplete="off"
                                      />
                                    </Box>
                                    <Box width="40%">
                                      <Select
                                        label="Weight unit"
                                        labelHidden
                                        options={[
                                          { label: "kg", value: "kg" },
                                          { label: "g", value: "g" },
                                          { label: "lb", value: "lb" },
                                          { label: "oz", value: "oz" },
                                        ]}
                                        value={variant.weightUnit}
                                        onChange={(value) => updateVariant(variantIndex, 'weightUnit', value)}
                                      />
                                    </Box>
                                  </InlineStack>
                                </Grid.Cell>
                              </Grid>
                            </BlockStack>
                          </Card>
                        ))}
                      </BlockStack>
                    )}
                  </>
                )}

                {/* Images Section */}
                <Text variant="headingMd" as="h2">Images</Text>
                <Banner tone="info">
                  Add Google Drive image URLs. Paste public Drive links (Anyone with link → View). One URL per line in each field.
                </Banner>

                {/* Display existing images */}
                {productImages.length > 0 && (
                  <BlockStack gap="300">
                    <Text variant="headingSm" as="h3">Current Images</Text>
                    <Grid>
                      {productImages.filter(img => !img.markedForDeletion).map((image) => (
                        <Grid.Cell key={image.id} columnSpan={{ xs: 6, sm: 4, md: 3, lg: 2, xl: 2 }}>
                          <Card padding="200">
                            <BlockStack gap="200">
                              <Thumbnail source={image.url} alt={image.altText} size="large" />
                              <InlineStack align="center" gap="200">
                                <Button
                                  size="micro"
                                  icon={DeleteIcon}
                                  destructive
                                  onClick={() => openDeleteImageModal(image)}
                                >
                                  Delete
                                </Button>
                              </InlineStack>
                            </BlockStack>
                          </Card>
                        </Grid.Cell>
                      ))}
                    </Grid>
                  </BlockStack>
                )}

                <BlockStack gap="300">
                  <InlineStack align="space-between">
                    <Text variant="headingSm" as="h3">Google Drive URLs</Text>
                    <Button onClick={addDriveUrlField} icon={PlusCircleIcon}>
                      Add URL field
                    </Button>
                  </InlineStack>

                  {driveUrlFields.map((field, index) => (
                    <Card key={field.id} padding="300">
                      <BlockStack gap="300">
                        <InlineStack align="space-between">
                          <Box width="100%">
                            <TextField
                              label={`Google Drive Image URLs ${index + 1}`}
                              multiline={3}
                              value={field.urls}
                              onChange={(value) => updateDriveUrlField(field.id, value)}
                              autoComplete="off"
                              helpText="Paste public Drive links. One URL per line."
                            />
                          </Box>
                          <Button
                            destructive
                            onClick={() => removeDriveUrlField(field.id)}
                            icon={DeleteIcon}
                            disabled={driveUrlFields.length <= 1}
                          />
                        </InlineStack>
                      </BlockStack>
                    </Card>
                  ))}
                </BlockStack>

                <Divider />

                {/* Collection */}
                <Text variant="headingMd" as="h2">Organization</Text>
                <Select
                  label="Collection"
                  options={[{ label: "Select...", value: "" }, ...collections]}
                  value={formData.collection}
                  onChange={handle("collection")}
                  helpText="Add this product to a collection"
                />

                {/* Submit Buttons */}
                <InlineStack align="end" gap="200">
                  <Button onClick={() => navigate("/app/product_list")}>
                    Cancel
                  </Button>
                  <Button submit variant="primary" disabled={isSubmitting}>
                    {isSubmitting ? "Updating..." : "Update Product"}
                  </Button>
                </InlineStack>
              </BlockStack>
            </form>
          </Card>
        </Layout.Section>
      </Layout>
      
      {/* Delete Image Modal */}
      <Modal
        open={deleteImageModal.open}
        onClose={closeDeleteImageModal}
        title="Delete Image"
        primaryAction={{
          content: "Delete",
          onAction: deleteImage,
          destructive: true,
        }}
        secondaryActions={[
          {
            content: "Cancel",
            onAction: closeDeleteImageModal,
          },
        ]}
      >
        <Modal.Section>
          <p>Are you sure you want to delete this image? This action cannot be undone.</p>
          {deleteImageModal.image && (
            <div style={{ marginTop: "16px" }}>
              <Thumbnail
                source={deleteImageModal.image.url}
                alt={deleteImageModal.image.altText}
                size="small"
              />
            </div>
          )}
        </Modal.Section>
      </Modal>
    </Page>
  );
}