// app/routes/app.dashboard.tsx
import type {LoaderFunctionArgs} from "react-router";
import {useNavigate} from "react-router";
import {Page, Card, Text, Button} from "@shopify/polaris";
import {authenticate} from "../shopify.server";

// Ensure the user/session is authenticated when opening the dashboard
export async function loader({request}: LoaderFunctionArgs) {
  await authenticate.admin(request);
  return null;
}

export default function Dashboard() {
  const navigate = useNavigate();

  const buttons = [
    {label: "Products List", path: "/app/product_list"},
    {label: "Add Product", path: "/app/product_add"},
    {label: "collection List", path: "/app/collection_list"},
    {label: "Add Collection", path: "/app/collections_add"},
    {label: "Meta fields", path: "/app/metafields"},





  ];

  return (
    <Page title="Dashboard">
      <Card>
        <div style={{padding: "16px 24px"}}>
          <Text as="p">Welcome to your Shopify app!</Text>
          <div style={{display: "flex", flexDirection: "column", gap: 12, marginTop: 16}}>
            {buttons.map((b) => (
              <Button key={b.path} onClick={() => navigate(b.path)} variant="primary">
                {b.label}
              </Button>
            ))}
          </div>
        </div>
      </Card>
    </Page>
  );
}