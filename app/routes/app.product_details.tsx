// app/routes/app.product_details.tsx
import type { LoaderFunctionArgs } from "react-router";
import { json } from "@remix-run/node";
import { authenticate } from "../shopify.server";

// Types for GraphQL responses
interface Metafield {
  namespace: string;
  key: string;
  value: string;
  type: string;
}

interface MetafieldEdge {
  node: Metafield;
}

interface SelectedOption {
  name?: string;
  value?: string;
}

interface Variant {
  id: string;
  title: string;
  sku: string;
  price: string;
  compareAtPrice?: string;
  inventoryQuantity: number;
  selectedOptions?: SelectedOption[];
  metafields: { edges: MetafieldEdge[] };
}

interface VariantEdge {
  node: Variant;
}

interface Collection {
  id: string;
  title: string;
}

interface CollectionEdge {
  node: Collection;
}

interface Product {
  id: string;
  title: string;
  description: string;
  descriptionHtml?: string;
  status: string;
  totalInventory: number;
  vendor: string;
  productType: string;
  metafields: { edges: MetafieldEdge[] };
  variants: { edges: VariantEdge[] };
  collections: { edges: CollectionEdge[] };
  featuredImage?: {
    url: string;
    altText?: string;
  };
  tags?: string[];
  createdAt: string;
  updatedAt: string;
}

interface GraphQLResponse {
  data?: {
    product: Product;
  };
  errors?: Array<{ message: string }>;
}

const PRODUCT_DETAILS_QUERY = `
  query ProductDetails($id: ID!) {
    product(id: $id) {
      id
      title
      description
      descriptionHtml
      status
      totalInventory
      vendor
      productType
      featuredImage { url altText }
      tags
      createdAt
      updatedAt
      metafields(first: 20) {
        edges {
          node {
            namespace
            key
            value
            type
          }
        }
      }
      variants(first: 10) {
        edges {
          node {
            id
            title
            sku
            price
            compareAtPrice
            inventoryQuantity
            selectedOptions {
              name
              value
            }
            metafields(first: 20) {
              edges {
                node {
                  namespace
                  key
                  value
                  type
                }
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

export async function loader({ request }: LoaderFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const url = new URL(request.url);
  const productId = url.searchParams.get("productId");
  
  if (!productId) {
    return json({ errors: [{ message: "Product ID is required" }] }, { status: 400 });
  }
  
  try {
    const response = await admin.graphql(PRODUCT_DETAILS_QUERY, { variables: { id: productId } });
    
    if (!response.ok) {
      throw new Error(`Failed to fetch product details: ${response.statusText}`);
    }
    
    const result = await response.json() as GraphQLResponse;
    
    if (result.errors && result.errors.length > 0) {
      return json({ errors: result.errors }, { status: 500 });
    }
    
    // Process the data to extract the specific fields you need
    const product = result.data?.product;
    
    if (!product) {
      return json({ errors: [{ message: "Product not found" }] }, { status: 404 });
    }
    
    // Extract metafields for size, material, and color
    const productMetafields: Record<string, string> = {};
    if (product.metafields && product.metafields.edges) {
      product.metafields.edges.forEach(({ node }: MetafieldEdge) => {
        if (node && node.key && node.value) {
          productMetafields[node.key] = node.value;
        }
      });
    }
    
    // Extract variant metafields for size, material, and color
    const variants = [];
    if (product.variants && product.variants.edges) {
      variants.push(...product.variants.edges.map(({ node }: VariantEdge) => {
        // Safely extract variant metafields
        const variantMetafields: Record<string, string> = {};
        if (node.metafields && node.metafields.edges) {
          node.metafields.edges.forEach(({ node }: MetafieldEdge) => {
            if (node && node.key && node.value) {
              variantMetafields[node.key] = node.value;
            }
          });
        }
        
        // Safely extract size, material, and color from selected options or metafields
        // Add comprehensive null checks
        let size = variantMetafields.size || '';
        let material = variantMetafields.material || '';
        let color = variantMetafields.color || '';
        
        // Check selectedOptions if they exist
        if (node.selectedOptions && Array.isArray(node.selectedOptions)) {
          const sizeOption = node.selectedOptions.find((opt: SelectedOption) => 
            opt && opt.name && typeof opt.name === 'string' && opt.name.toLowerCase() === 'size'
          );
          if (sizeOption && sizeOption.value) {
            size = sizeOption.value;
          }
          
          const materialOption = node.selectedOptions.find((opt: SelectedOption) => 
            opt && opt.name && typeof opt.name === 'string' && opt.name.toLowerCase() === 'material'
          );
          if (materialOption && materialOption.value) {
            material = materialOption.value;
          }
          
          const colorOption = node.selectedOptions.find((opt: SelectedOption) => 
            opt && opt.name && typeof opt.name === 'string' && opt.name.toLowerCase() === 'color'
          );
          if (colorOption && colorOption.value) {
            color = colorOption.value;
          }
        }
        
        return {
          id: node.id,
          title: node.title || '',
          sku: node.sku || '',
          price: node.price || '',
          compareAtPrice: node.compareAtPrice || '',
          inventoryQuantity: node.inventoryQuantity || 0,
          size,
          material,
          color
        };
      }));
    }
    
    // Extract collections
    const collections = [];
    if (product.collections && product.collections.edges) {
      collections.push(...product.collections.edges.map(({ node }: CollectionEdge) => ({
        id: node.id,
        title: node.title || ''
      })));
    }
    
    // Return the processed data
    return json({
      data: {
        product: {
          id: product.id,
          title: product.title || '',
          description: product.descriptionHtml || product.description || '',
          inventory: product.totalInventory || 0,
          vendor: product.vendor || '',
          productType: product.productType || '',
          size: productMetafields.size || '',
          material: productMetafields.material || '',
          color: productMetafields.color || '',
          featuredImage: product.featuredImage || null,
          tags: product.tags || [],
          createdAt: product.createdAt || '',
          updatedAt: product.updatedAt || '',
          variants,
          collections
        }
      }
    });
  } catch (error: any) {
    console.error('Error in product_details loader:', error);
    return json({ errors: [{ message: error.message || 'Unknown error occurred' }] }, { status: 500 });
  }
}