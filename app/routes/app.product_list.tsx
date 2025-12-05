// app/routes/app.product_list.tsx
import type { LoaderFunctionArgs, ActionFunctionArgs } from "react-router";
import { useNavigate } from "react-router";

import {
  useLoaderData,
  useRouteError,
  isRouteErrorResponse,
  Form,
  redirect,
  useNavigation,
  useSearchParams,
} from "react-router";
import {
  Page,
  Layout,
  Card,
  IndexTable,
  Thumbnail,
  Text,
  Box,
  Badge,
  Pagination,
  InlineStack,
  Button,
  Modal,
  ResourceList,
  BlockStack,
  Divider,
  Banner,
  Grid,
} from "@shopify/polaris";
import { useMemo, useState, useEffect } from "react";
import { authenticate } from "../shopify.server";

// GraphQL
const PRODUCTS_QUERY = `
  query Products($first: Int!, $after: String) {
    products(first: $first, after: $after, sortKey: TITLE) {
      edges {
        cursor
        node {
          id
          title
          handle
          status
          totalInventory
          onlineStoreUrl
          featuredImage { url altText }
          variants(first: 1) { edges { node { id price } } }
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

const DELETE_PRODUCT_MUTATION = `
  mutation productDelete($id: ID!) {
    productDelete(input: {id: $id}) {
      deletedProductId
      userErrors { field message }
    }
  }
`;

// Types
interface ProductVariant { 
  id: string; 
  price: string; 
  compareAtPrice?: string;
  weight?: number;
  weightUnit?: string;
  inventoryQuantity?: number;
  selectedOptions?: { name: string; value: string }[];
  title?: string;
  sku?: string;
  size?: string;
  material?: string;
  color?: string;
}
interface ProductImage { url: string; altText: string | null; }
interface Product {
  id: string;
  title: string;
  handle: string;
  description?: string;
  descriptionHtml?: string;
  status: "ACTIVE" | "DRAFT" | "ARCHIVED";
  totalInventory: number;
  onlineStoreUrl: string | null;
  vendor?: string;
  productType?: string;
  tags?: string[];
  createdAt: string;
  updatedAt: string;
  featuredImage: ProductImage | null;
  images: { edges: { node: ProductImage }[] };
  variants: { edges: { node: ProductVariant }[] };
  collections: { edges: { node: { id: string; title: string } }[] };
  size?: string;
  material?: string;
  color?: string;
}
interface ProductEdge { cursor: string; node: Product; }
interface PageInfo { hasNextPage: boolean; hasPreviousPage: boolean; endCursor: string | null; startCursor: string | null; }
interface ProductsResponse { products: { edges: ProductEdge[]; pageInfo: PageInfo; }; }
interface GraphQLResult { data?: ProductsResponse; errors?: Array<{ message: string }>; }
interface LoaderData { 
  edges: ProductEdge[]; 
  pageInfo: PageInfo; 
  totalItems: number;
  shop: string;
}
interface DeleteProductResponse {
  data?: { productDelete: { deletedProductId: string; userErrors: Array<{ field: string; message: string }>; }; };
  errors?: Array<{ message: string }>;
}

// Updated Loader with shop domain
export async function loader({ request }: LoaderFunctionArgs) {
  const { admin, session } = await authenticate.admin(request);
  const url = new URL(request.url);
  const after = url.searchParams.get("after");
  const first = 10;

  const response = await admin.graphql(PRODUCTS_QUERY, { variables: { first, after } });
  if (!response.ok) throw new Response(`GraphQL Error: ${response.statusText}`, { status: response.status });
  const result = (await response.json()) as GraphQLResult;

  if (result.errors?.length) throw new Response(`GraphQL Errors: ${result.errors.map(e => e.message).join(", ")}`, { status: 500 });
  if (!result.data) throw new Response("No data received from Shopify", { status: 500 });

  const { edges, pageInfo } = result.data.products;
  return { 
    edges, 
    pageInfo, 
    totalItems: edges.length,
    shop: session.shop
  };
}

// Action: Delete Product
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();
  const productId = formData.get("productId") as string;
  if (!productId) throw new Response("Missing product ID", { status: 400 });

  const response = await admin.graphql(DELETE_PRODUCT_MUTATION, { variables: { id: productId } });
  if (!response.ok) throw new Response(`Delete failed: ${response.statusText}`, { status: response.status });

  const result = (await response.json()) as DeleteProductResponse;
  if (result.errors?.length) throw new Response(`Delete errors: ${result.errors.map(e => e.message).join(", ")}`, { status: 400 });
  if (result.data?.productDelete.userErrors?.length) throw new Response(`Delete failed: ${result.data.productDelete.userErrors.map(e => e.message).join(", ")}`, { status: 400 });

  return redirect("/app/product_list");
}

// Helper function to safely get lowercase string
const safeToLowerCase = (str: any): string => {
  if (str && typeof str === 'string' && str.toLowerCase) {
    return str.toLowerCase();
  }
  return '';
};

// Component
export default function ProductListPage() {
  const { edges, pageInfo, shop } = useLoaderData() as LoaderData;
  const navigation = useNavigation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [deletingProductId, setDeletingProductId] = useState<string | null>(null);
  const navigate = useNavigate();
  const isDeleting = navigation.state !== "idle";
  
  // State for product details modal
  const [detailsModalOpen, setDetailsModalOpen] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);

  // Set session storage on component mount
  useEffect(() => {
    // Store shop info in session storage for use across the app
    if (shop) {
      sessionStorage.setItem('shop', shop);
    }
  }, [shop]);

  // Function to fetch product details using admin GraphQL client
  const fetchProductDetails = async (productId: string) => {
    setIsLoadingDetails(true);
    setDetailsError(null);
    
    try {
      // Use the admin GraphQL client directly
      const response = await fetch('/app/product_details?productId=' + encodeURIComponent(productId), {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
        },
      });
      
      if (!response.ok) {
        throw new Error(`Failed to fetch product details: ${response.statusText}`);
      }
      
      const data = await response.json();
      
      if (data.errors && data.errors.length > 0) {
        throw new Error(data.errors.map((e: any) => e.message).join(", "));
      }
      
      if (data.data && data.data.product) {
        setSelectedProduct(data.data.product);
      } else {
        throw new Error("Product not found");
      }
    } catch (error: any) {
      console.error("Error fetching product details:", error);
      setDetailsError(error.message || "Failed to load product details");
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const handleDelete = (productId: string) => setDeletingProductId(productId);

  // Function to redirect to Shopify admin product page
  const redirectToShopifyAdmin = (productId: string) => {
    // Extract the numeric ID from the GID (format: gid://shopify/Product/123456789)
    const idParts = productId.split('/');
    const numericId = idParts[idParts.length - 1];
    
    // Construct the Shopify admin URL using the shop from loader data
    const adminUrl = `https://${shop}/admin/products/${numericId}`;
    
    // Open in new tab
    window.open(adminUrl, '_blank');
  };

  // Function to redirect to edit page
  // *** CORRECTED: URL-encode the productId ***
  const redirectToEditPage = (productId: string) => {
    navigate(`/app/product_edit/${encodeURIComponent(productId)}`);
  };

  // Function to open product details modal
  const openDetailsModal = (productId: string) => {
    fetchProductDetails(productId);
    setDetailsModalOpen(true);
  };

  const handleNext = () => {
    if (pageInfo.hasNextPage && pageInfo.endCursor) {
      const newSearchParams = new URLSearchParams();
      newSearchParams.set("after", pageInfo.endCursor);
      setSearchParams(newSearchParams);
    }
  };
  
  const handlePrevious = () => setSearchParams(new URLSearchParams());

  const rows = useMemo(() => {
    try {
      return edges.map(({ node }, index) => {
        // Add comprehensive null checks
        if (!node) {
          return null;
        }
        
        const price = node.variants && node.variants.edges && node.variants.edges[0] && node.variants.edges[0].node 
          ? node.variants.edges[0].node.price 
          : null;
        
        const productId = node.id ? node.id.split("/").pop() || node.id : '';
        const isThisProductDeleting = deletingProductId === node.id && isDeleting;

        // Use the safeToLowerCase helper function
        const statusLower = safeToLowerCase(node.status);

        return (
          <IndexTable.Row id={node.id} key={node.id} position={index}>
            <IndexTable.Cell>
              <InlineStack align="start" gap="200">
                <Thumbnail 
                  size="small" 
                  source={node.featuredImage?.url || ""} 
                  alt={node.featuredImage?.altText || node.title || ""} 
                />
                <div>
                  <Text as="span" variant="bodyMd" fontWeight="semibold">{node.title || ""}</Text><br/>
                  <Text as="span" tone="subdued" variant="bodySm">{node.handle || ""}</Text>
                </div>
              </InlineStack>
            </IndexTable.Cell>
            <IndexTable.Cell>{price ? `$${price}` : "—"}</IndexTable.Cell>
            <IndexTable.Cell>
              <Badge tone={statusLower === "active" ? "success" : statusLower === "draft" ? "attention" : "critical"}>
                {statusLower}
              </Badge>
            </IndexTable.Cell>
            <IndexTable.Cell>{node.totalInventory ?? "—"}</IndexTable.Cell>
            <IndexTable.Cell>
              {node.onlineStoreUrl ? 
                <a href={node.onlineStoreUrl} target="_blank" rel="noopener noreferrer" style={{ textDecoration:'none', color:'var(--p-color-text-info)'}}>
                  <Text as="span" variant="bodyMd">View online</Text>
                </a> : 
                <Text as="span" tone="subdued">No URL</Text>
              }
            </IndexTable.Cell>
            <IndexTable.Cell>
              <InlineStack gap="200">
                {/* View button - redirects to Shopify admin */}
                <Button 
                  size="slim" 
                  variant="primary" 
                  onClick={() => redirectToShopifyAdmin(node.id || "")}
                >
                  View
                </Button>
                
                {/* Edit button - redirects to edit page */}
                <Button 
                  size="slim" 
                  onClick={() => redirectToEditPage(node.id || "")}
                >
                  Edit
                </Button>
                
                {/* Details button - opens modal */}
                <Button 
                  size="slim" 
                  onClick={() => openDetailsModal(node.id || "")}
                >
                  Details
                </Button>
                
                <Form method="post" onSubmit={() => handleDelete(node.id || "")}>
                  <input type="hidden" name="productId" value={node.id || ""} />
                  <Button 
                    size="slim" 
                    tone="critical" 
                    submit 
                    loading={isThisProductDeleting} 
                    disabled={isDeleting}
                  >
                    Delete
                  </Button>
                </Form>
              </InlineStack>
            </IndexTable.Cell>
          </IndexTable.Row>
        );
      }).filter(Boolean); // Filter out any null rows
    } catch (error) {
      console.error("Error creating product rows:", error);
      return [];
    }
  }, [edges, isDeleting, deletingProductId, shop, navigate]);

  const isFirstPage = !searchParams.get('after');

  return (
    <Page 
      title="Products" 
      subtitle="Manage your Shopify products"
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
                <Text as="p" tone="subdued" alignment="center">No products found in your store.</Text>
                <Box paddingBlockStart="200">
                  <Button onClick={() => navigate("/app/dash")} variant="primary">Back to Dashboard</Button>
                </Box>
              </Box>
            ) : (
              <>
                <IndexTable
                  resourceName={{ singular: "product", plural: "products" }}
                  itemCount={rows.length}
                  selectable={false}
                  headings={[
                    { title: "Product" },
                    { title: "Price" },
                    { title: "Status" },
                    { title: "Inventory" },
                    { title: "Store" },
                    { title: "Actions" },
                  ]}
                >
                  {rows}
                </IndexTable>
                <Box padding="400">
                  <InlineStack align="center" blockAlign="center">
                    <Pagination
                      hasPrevious={!isFirstPage}
                      hasNext={pageInfo.hasNextPage}
                      onPrevious={handlePrevious}
                      onNext={handleNext}
                    />
                  </InlineStack>
                </Box>
              </>
            )}
          </Card>
        </Layout.Section>
      </Layout>

      {/* Product Details Modal */}
      <Modal
        open={detailsModalOpen}
        onClose={() => {
          setDetailsModalOpen(false);
          setSelectedProduct(null);
          setDetailsError(null);
        }}
        title={selectedProduct?.title || "Product Details"}
        size="large"
        primaryAction={{
          content: "Back to Products",
          onAction: () => setDetailsModalOpen(false),
        }}
      >
        <Modal.Section>
          {isLoadingDetails ? (
            <Box padding="400">
              <Text as="p">Loading product details...</Text>
            </Box>
          ) : detailsError ? (
            <Box padding="400">
              <Banner tone="critical">
                <Text as="p">{detailsError}</Text>
              </Banner>
            </Box>
          ) : selectedProduct ? (
            <BlockStack gap="400">
              {/* Product Image */}
              {selectedProduct.featuredImage && (
                <Box>
                  <img 
                    src={selectedProduct.featuredImage.url} 
                    alt={selectedProduct.featuredImage.altText || selectedProduct.title || ""}
                    style={{ 
                      width: '100%', 
                      maxHeight: '300px', 
                      objectFit: 'contain',
                      borderRadius: '8px'
                    }}
                  />
                </Box>
              )}
              
              {/* Product Information */}
              <Card>
                <Box padding="400">
                  <BlockStack gap="300">
                    <Text as="h2" variant="headingMd">Product Information</Text>
                    
                    <Grid>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Status</Text>
                          <Badge tone={safeToLowerCase(selectedProduct.status) === "active" ? "success" : safeToLowerCase(selectedProduct.status) === "draft" ? "attention" : "critical"}>
                            {safeToLowerCase(selectedProduct.status)}
                          </Badge>
                        </Box>
                      </Grid.Cell>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Vendor</Text>
                          <Text as="p">{selectedProduct.vendor || "—"}</Text>
                        </Box>
                      </Grid.Cell>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Product Type</Text>
                          <Text as="p">{selectedProduct.productType || "—"}</Text>
                        </Box>
                      </Grid.Cell>
                    </Grid>
                    
                    <Divider />
                    
                    <Box>
                      <Text as="p" variant="bodySm" tone="subdued">Description</Text>
                      <div 
                        dangerouslySetInnerHTML={{ __html: selectedProduct.descriptionHtml || selectedProduct.description || "No description" }}
                      />
                    </Box>
                    
                    <Divider />
                    
                    <Box>
                      <Text as="p" variant="bodySm" tone="subdued">Tags</Text>
                      <Text as="p">{selectedProduct.tags?.join(", ") || "—"}</Text>
                    </Box>
                    
                    <Divider />
                    
                    <Grid>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Created</Text>
                          <Text as="p">{selectedProduct.createdAt ? new Date(selectedProduct.createdAt).toLocaleDateString() : "—"}</Text>
                        </Box>
                      </Grid.Cell>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 6, xl: 6 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Last Updated</Text>
                          <Text as="p">{selectedProduct.updatedAt ? new Date(selectedProduct.updatedAt).toLocaleDateString() : "—"}</Text>
                        </Box>
                      </Grid.Cell>
                    </Grid>
                  </BlockStack>
                </Box>
              </Card>
              
              {/* Product Attributes */}
              <Card>
                <Box padding="400">
                  <Text as="h2" variant="headingMd">Product Attributes</Text>
                  <Box paddingBlockStart="300">
                    <Grid>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Size</Text>
                          <Text as="p">{selectedProduct.size || "—"}</Text>
                        </Box>
                      </Grid.Cell>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Material</Text>
                          <Text as="p">{selectedProduct.material || "—"}</Text>
                        </Box>
                      </Grid.Cell>
                      <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                        <Box>
                          <Text as="p" variant="bodySm" tone="subdued">Color</Text>
                          <Text as="p">{selectedProduct.color || "—"}</Text>
                        </Box>
                      </Grid.Cell>
                    </Grid>
                  </Box>
                </Box>
              </Card>
              
              {/* Variants */}
              {selectedProduct.variants && selectedProduct.variants.edges && selectedProduct.variants.edges.length > 0 && (
                <Card>
                  <Box padding="400">
                    <Text as="h2" variant="headingMd">Variants</Text>
                    <Box paddingBlockStart="300">
                      <ResourceList
                        resourceName={{ singular: "variant", plural: "variants" }}
                        items={selectedProduct.variants.edges.map(edge => edge.node)}
                        renderItem={(item, index) => (
                          <ResourceList.Item 
                            id={item.id} 
                            key={item.id}
                            onClick={() => {}}
                          >
                            <Grid>
                              <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                                <Box>
                                  <Text as="p" fontWeight="semibold">{item.title || `Variant ${index + 1}`}</Text>
                                  <Text as="p" variant="bodySm" tone="subdued">SKU: {item.sku || "—"}</Text>
                                </Box>
                              </Grid.Cell>
                              <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                                <Box>
                                  <Text as="p">${item.price}</Text>
                                  {item.compareAtPrice && (
                                    <Text as="p" variant="bodySm" tone="subdued">
                                      Compare at: ${item.compareAtPrice}
                                    </Text>
                                  )}
                                </Box>
                              </Grid.Cell>
                              <Grid.Cell columnSpan={{ xs: 6, sm: 3, md: 3, lg: 4, xl: 4 }}>
                                <Box>
                                  <Text as="p" variant="bodySm" tone="subdued">Inventory</Text>
                                  <Text as="p">{item.inventoryQuantity || "—"}</Text>
                                </Box>
                              </Grid.Cell>
                            </Grid>
                          </ResourceList.Item>
                        )}
                      />
                    </Box>
                  </Box>
                </Card>
              )}
              
              {/* Collections */}
              {selectedProduct.collections && selectedProduct.collections.edges && selectedProduct.collections.edges.length > 0 && (
                <Card>
                  <Box padding="400">
                    <Text as="h2" variant="headingMd">Collections</Text>
                    <Box paddingBlockStart="300">
                      <ResourceList
                        resourceName={{ singular: "collection", plural: "collections" }}
                        items={selectedProduct.collections.edges.map(edge => edge.node)}
                        renderItem={(item) => (
                          <ResourceList.Item 
                            id={item.id}
                            onClick={() => {}}
                          >
                            <Text as="p">{item.title}</Text>
                          </ResourceList.Item>
                        )}
                      />
                    </Box>
                  </Box>
                </Card>
              )}
            </BlockStack>
          ) : (
            <Box padding="400">
              <Text as="p">No product selected.</Text>
            </Box>
          )}
        </Modal.Section>
      </Modal>
    </Page>
  );
}

// Error Boundary
export function ErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();
  
  if (isRouteErrorResponse(error)) {
    return (
      <Page title="Error">
        <Layout>
          <Layout.Section>
            <Card>
              <Box padding="400">
                <Text as="h2" variant="headingLg">Error {error.status}</Text>
                <Text as="p" tone="critical">{typeof error.data === 'string' ? error.data : 'An error occurred'}</Text>
                <Box paddingBlockStart="400">
                  <InlineStack gap="200">
                    <Button onClick={() => navigate("/app/product_list")} variant="primary">Back to Products</Button>
                    <Button onClick={() => navigate("/app/dash")}>Back to Dashboard</Button>
                  </InlineStack>
                </Box>
              </Box>
            </Card>
          </Layout.Section>
        </Layout>
      </Page>
    );
  }
  const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
  return (
    <Page title="Unexpected Error">
      <Layout>
        <Layout.Section>
          <Card>
            <Box padding="400">
              <Text as="h2" variant="headingLg">Unexpected Error</Text>
              <Text as="p" tone="critical">{errorMessage}</Text>
              <Box paddingBlockStart="400">
                <InlineStack gap="200">
                  <Button onClick={() => navigate("/app/product_list")} variant="primary">Back to Products</Button>
                  <Button onClick={() => navigate("/app/dash")}>Back to Dashboard</Button>
                </InlineStack>
              </Box>
            </Box>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}