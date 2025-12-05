// app/routes/app.collection_details.tsx

// Change the import from LoaderFunctionArgs to ActionFunctionArgs
import type { ActionFunctionArgs } from "react-router"; 
import { authenticate } from "../shopify.server";

const COLLECTION_DETAILS_QUERY = `
query CollectionDetails($id: ID!) {
  collection(id: $id) {
    id
    title
    description
    descriptionHtml
    handle
    ruleSet {
      appliedDisjunctively
      rules {
        column
        relation
        condition
      }
    }
    metafields(first: 10) {
      edges {
        node {
          namespace
          key
          value
        }
      }
    }
    products(first: 10) {
      edges {
        node {
          id
          title
          handle
          featuredImage {
            url
            altText
          }
          vendor
          productType
          priceRangeV2 {
            minVariantPrice {
              amount
              currencyCode
            }
          }
        }
      }
      pageInfo {
        hasNextPage
        hasPreviousPage
      }
    }
  }
}
`;

interface GraphQLResponse<T = any> {
  data?: T;
  errors?: Array<{ message: string }>;
}

// Change from loader to action to handle POST requests
export async function action({ request }: ActionFunctionArgs) {
  const { admin } = await authenticate.admin(request);
  
  // Get collectionId from the request body, not URL params
  const body = await request.json();
  const { collectionId } = body;
  
  if (!collectionId) {
    return new Response(
      JSON.stringify({ errors: [{ message: "Missing collection ID" }] }),
      { 
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }

  try {
    const response = await admin.graphql(COLLECTION_DETAILS_QUERY, { 
      variables: { id: collectionId } 
    });
    
    if (!response.ok) {
      throw new Error(`GraphQL Error: ${response.statusText}`);
    }
    
    const result: GraphQLResponse<{ collection: any }> = await response.json();
    
    if (result.errors && result.errors.length > 0) {
      return new Response(
        JSON.stringify({ errors: result.errors }),
        { 
          status: 400,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }
    
    if (!result.data?.collection) {
      return new Response(
        JSON.stringify({ errors: [{ message: "Collection not found" }] }),
        { 
          status: 404,
          headers: { 'Content-Type': 'application/json' }
        }
      );
    }

    return new Response(
      JSON.stringify({ collection: result.data.collection }),
      { 
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  } catch (error: any) {
    return new Response(
      JSON.stringify({ errors: [{ message: error.message }] }),
      { 
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      }
    );
  }
}