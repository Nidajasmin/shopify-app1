// app/routes/app.product_select.tsx
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData, useNavigate } from "react-router";
import { Page, Card, Layout, ResourceList, Text, Button } from "@shopify/polaris";
import { authenticate } from "../shopify.server";

const GET_PRODUCTS_QUERY = `#graphql
  query getProducts($first: Int!) {
    products(first: $first) {
      edges {
        node {
          id
          title
        }
      }
    }
  }
`;

interface Product {
  id: string;
  title: string;
}

interface LoaderData {
  products: Product[];
}

export async function loader({ request }: LoaderFunctionArgs): Promise<LoaderData> {
  const { admin } = await authenticate.admin(request);
  
  const response = await admin.graphql(GET_PRODUCTS_QUERY, {
    variables: {
      first: 50,
    },
  });
  
  const responseJson = await response.json();
  const products = responseJson.data.products.edges.map((edge: any) => edge.node);
  
  return { 
    products,
  };
}

export default function ProductSelect() {
  const { products } = useLoaderData() as LoaderData;
  const navigate = useNavigate();

  const handleManageMetafields = (productId: string) => {
    navigate(`/app/product_metafields/${productId}`);
  };

  const handleBack = () => {
    navigate("/app/metafields");
  };

  // Helper function to extract product ID safely
  const getProductId = (id: string): string => {
    const parts = id.split('/');
    return parts.pop() || id; // Return the last part or original ID if pop() returns undefined
  };

  return (
    <Page 
      title="Select a Product"
      backAction={{
        content: 'Back',
        onAction: handleBack
      }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <ResourceList
              resourceName={{ singular: 'product', plural: 'products' }}
              items={products}
              renderItem={(product) => {
                const { id, title } = product;
                const productId = getProductId(id);
                
                return (
                  <ResourceList.Item
                    id={id}
                    accessibilityLabel={`View details for ${title}`}
                    onClick={() => handleManageMetafields(productId)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text variant="bodyMd" fontWeight="semibold" as="h3">
                        {title}
                      </Text>
                      <Button 
                        variant="primary" 
                        onClick={() => handleManageMetafields(productId)}
                      >
                        Manage Metafields
                      </Button>
                    </div>
                  </ResourceList.Item>
                );
              }}
            />
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}