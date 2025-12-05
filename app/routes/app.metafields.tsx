// app/routes/app.metafields.tsx
import type { LoaderFunctionArgs } from "react-router";
import { useLoaderData, useNavigate } from "react-router";
import { Page, Card, Layout, ChoiceList, Button, BlockStack } from "@shopify/polaris";
import { useState } from "react";
import { authenticate } from "../shopify.server";

export async function loader({ request }: LoaderFunctionArgs) {
  const { session } = await authenticate.admin(request);
  return { shop: session.shop };
}

export default function MetafieldsPage() {
  const { shop } = useLoaderData();
  const navigate = useNavigate();
  const [selectedType, setSelectedType] = useState<string[]>(['product']);

  const handleManageMetafields = () => {
    if (selectedType[0] === 'product') {
      navigate(`/app/product_metafield_list?shop=${shop}`);
    } else if (selectedType[0] === 'collection') {
      navigate(`/app/collection_metafield_list?shop=${shop}`);
    }
  };

  const handleAddMetafields = () => {
    if (selectedType[0] === 'product') {
      navigate(`/app/product_select?shop=${shop}`);
    } else if (selectedType[0] === 'collection') {
      navigate(`/app/collection_select?shop=${shop}`);
    }
  };

  return (
    <Page title="Manage Metafields">
      <Layout>
        <Layout.Section>
          <Card>
            <BlockStack gap="400">
              <ChoiceList
                title="Select Resource Type"
                choices={[
                  { label: 'Product Metafields', value: 'product' },
                  { label: 'Collection Metafields', value: 'collection' },
                ]}
                selected={selectedType}
                onChange={setSelectedType}
              />
              <Button variant="primary" onClick={handleManageMetafields}>
                Manage {selectedType[0] === 'product' ? 'Product' : 'Collection'} Metafields
              </Button>
              <Button variant="secondary" onClick={handleAddMetafields}>
                Add Metafields to {selectedType[0] === 'product' ? 'Product' : 'Collection'}
              </Button>
            </BlockStack>
          </Card>
        </Layout.Section>
      </Layout>
    </Page>
  );
}