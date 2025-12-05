// app/routes/app.collection_select.tsx
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData, useNavigate } from "react-router";
import { Page, Card, Layout, ResourceList, Text, Button } from "@shopify/polaris";
import { authenticate } from "../shopify.server";

const GET_COLLECTIONS_QUERY = `#graphql
  query getCollections($first: Int!) {
    collections(first: $first) {
      edges {
        node {
          id
          title
        }
      }
    }
  }
`;

interface Collection {
  id: string;
  title: string;
}

interface LoaderData {
  collections: Collection[];
}

export async function loader({ request }: LoaderFunctionArgs): Promise<LoaderData> {
  const { admin } = await authenticate.admin(request);
  
  const response = await admin.graphql(GET_COLLECTIONS_QUERY, {
    variables: {
      first: 50,
    },
  });
  
  const responseJson = await response.json();
  const collections = responseJson.data.collections.edges.map((edge: any) => edge.node);
  
  return { 
    collections,
  };
}

export default function CollectionSelect() {
  const { collections } = useLoaderData() as LoaderData;
  const navigate = useNavigate();

  const handleManageMetafields = (collectionId: string) => {
    navigate(`/app/collection_metafields/${collectionId}`);
  };

  const handleBack = () => {
    navigate("/app/metafields");
  };

  // Helper function to extract collection ID safely
  const getCollectionId = (id: string): string => {
    const parts = id.split('/');
    return parts.pop() || id; // Return the last part or original ID if pop() returns undefined
  };

  return (
    <Page 
      title="Select a Collection"
      backAction={{
        content: 'Back',
        onAction: handleBack
      }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <ResourceList
              resourceName={{ singular: 'collection', plural: 'collections' }}
              items={collections}
              renderItem={(collection) => {
                const { id, title } = collection;
                const collectionId = getCollectionId(id);
                
                return (
                  <ResourceList.Item
                    id={id}
                    accessibilityLabel={`View details for ${title}`}
                    onClick={() => handleManageMetafields(collectionId)}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <Text variant="bodyMd" fontWeight="semibold" as="h3">
                        {title}
                      </Text>
                      <Button 
                        variant="primary" 
                        onClick={() => handleManageMetafields(collectionId)}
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