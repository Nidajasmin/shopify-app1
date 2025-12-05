// app/routes/app.productForm.tsx

import type { ActionFunctionArgs, LoaderFunctionArgs } from "react-router";
import { json } from "@remix-run/node";
import {
  useNavigation,
  useActionData,
  Form, // ← Change this import
} from "@remix-run/react"; // ← Import from @remix-run/react
import {
  Page,
  Layout,
  Card,
  TextField,
  Button,
  Banner,
  FormLayout,
} from "@shopify/polaris";
import { authenticate } from "../shopify.server";

interface ActionData {
  success?: boolean;
  error?: string;
  product?: any;
}

// --- BACKEND LOGIC ---
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  const formData = await request.formData();

  const title = formData.get("title");
  const price = formData.get("price");
  const description = formData.get("description");

  if (!title || !price) {
    return json<ActionData>({ error: "Title and Price are required." }, { status: 400 });
  }

  try {
    const CREATE_PRODUCT_MUTATION = `
      mutation productCreate($input: ProductInput!) {
        productCreate(input: $input) {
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

    const response = await admin.graphql(CREATE_PRODUCT_MUTATION, {
      variables: {
        input: {
          title: title,
          bodyHtml: description,
          variants: [{ price: price }],
        },
      },
    });

    const responseJson = await response.json();
    const { data } = responseJson;

    if (data?.productCreate?.userErrors?.length) {
      return json<ActionData>({ error: data.productCreate.userErrors[0].message }, { status: 400 });
    }

    return json<ActionData>({ success: true, product: data.productCreate.product });

  } catch (error) {
    console.error("Error creating product:", error);
    return json<ActionData>({ error: "Failed to create product." }, { status: 500 });
  }
}

export async function loader({ request }: LoaderFunctionArgs) {
  await authenticate.admin(request);
  return json({});
}

// --- FRONTEND UI ---
export default function ProductFormPage() {
  const actionData = useActionData<ActionData>();
  const navigation = useNavigation();
  const isLoading = navigation.state === "submitting";

  return (
    <Page
      title="Create a New Product"
      backAction={{ url: "/app" }}
    >
      <Layout>
        <Layout.Section>
          <Card>
            <Form method="POST"> {/* ← Use Form from @remix-run/react */}
              <FormLayout>
                <TextField
                  name="title"
                  label="Product Title"
                  placeholder="Bag"
                  autoComplete="off"
                  disabled={isLoading}
                />
                <TextField
                  name="price"
                  label="Price (in USD)"
                  type="number"
                  prefix="$"
                  placeholder="12"
                  autoComplete="off"
                  disabled={isLoading}
                />
                <TextField
                  name="description"
                  label="Description"
                  multiline={4}
                  placeholder="A detailed description of your product."
                  autoComplete="off"
                  disabled={isLoading}
                />
                <Button
                  submit
                  variant="primary"
                  loading={isLoading}
                  disabled={isLoading}
                >
                  Create Product
                </Button>
              </FormLayout>
            </Form>
          </Card>
        </Layout.Section>

        {actionData?.error && (
          <Layout.Section>
            <Banner tone="critical" title="Error">
              <p>{actionData.error}</p>
            </Banner>
          </Layout.Section>
        )}

        {actionData?.success && (
          <Layout.Section>
            <Banner tone="success" title="Success">
              <p>Product created successfully!</p>
            </Banner>
          </Layout.Section>
        )}
      </Layout>
    </Page>
  );
}