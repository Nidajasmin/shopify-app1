//lib/queries.ts
import { gql } from 'graphql-request';

// Products
export const GET_PRODUCTS = gql`
  query GetProducts($first: Int!) {
    products(first: $first) {
      edges {
        node {
          id
          title
          handle
          descriptionHtml
          productType
          vendor
          status
          totalVariants
          createdAt
          updatedAt
          variants(first: 10) {
            edges {
              node {
                id
                price
                sku
                inventoryQuantity
                inventoryItem {
                  id
                  tracked
                }
              }
            }
          }
          images(first: 1) {
            edges {
              node {
                id
                url
                altText
              }
            }
          }
          metafields(first: 10) {
            edges {
              node {
                id
                key
                namespace
                value
                type
              }
            }
          }
          collections(first: 5) {
            edges {
              node {
                id
                title
              }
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
`;

export const CREATE_PRODUCT = gql`
  mutation ProductCreate($input: ProductInput!) {
    productCreate(input: $input) {
      product {
        id
        title
        handle
        descriptionHtml
        productType
        vendor
        status
        variants(first: 1) {
          edges {
            node {
              id
              price
              sku
              inventoryQuantity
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

export const UPDATE_PRODUCT = gql`
  mutation ProductUpdate($id: ID!, $input: ProductInput!) {
    productUpdate(id: $id, input: $input) {
      product {
        id
        title
        handle
        descriptionHtml
        productType
        vendor
        status
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const DELETE_PRODUCT = gql`
  mutation ProductDelete($id: ID!) {
    productDelete(id: $id) {
      deletedProductId
      userErrors {
        field
        message
      }
    }
  }
`;

// Collections
export const GET_COLLECTIONS = gql`
  query GetCollections($first: Int!) {
    collections(first: $first) {
      edges {
        node {
          id
          title
          handle
          descriptionHtml
          ruleSet {
            rules {
              column
              relation
              condition
            }
          }
          image {
            id
            url
            altText
          }
          productsCount
          metafields(first: 10) {
            edges {
              node {
                id
                key
                namespace
                value
                type
              }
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
`;

export const CREATE_COLLECTION = gql`
  mutation CollectionCreate($input: CollectionInput!) {
    collectionCreate(input: $input) {
      collection {
        id
        title
        handle
        descriptionHtml
        ruleSet {
          rules {
            column
            relation
            condition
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

export const UPDATE_COLLECTION = gql`
  mutation CollectionUpdate($id: ID!, $input: CollectionInput!) {
    collectionUpdate(id: $id, input: $input) {
      collection {
        id
        title
        handle
        descriptionHtml
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const DELETE_COLLECTION = gql`
  mutation CollectionDelete($id: ID!) {
    collectionDelete(id: $id) {
      deletedCollectionId
      userErrors {
        field
        message
      }
    }
  }
`;

// Inventory
export const GET_INVENTORY = gql`
  query GetInventory($first: Int!) {
    inventoryItems(first: $first) {
      edges {
        node {
          id
          sku
          tracked
          unitCost {
            amount
            currencyCode
          }
          inventoryLevels(first: 10) {
            edges {
              node {
                id
                available
                location {
                  id
                  name
                }
              }
            }
          }
          variant {
            id
            title
            product {
              id
              title
            }
          }
        }
      }
    }
  }
`;

export const UPDATE_INVENTORY = gql`
  mutation InventoryAdjustQuantity($input: InventoryAdjustQuantityInput!) {
    inventoryAdjustQuantity(input: $input) {
      inventoryLevel {
        id
        available
        location {
          id
          name
        }
      }
      userErrors {
        field
        message
      }
    }
  }
`;

export const BULK_UPDATE_INVENTORY = gql`
  mutation BulkInventoryLevelsUpdate($input: InventoryBulkAdjustQuantityAtLocationInput!) {
    inventoryBulkAdjustQuantityAtLocation(input: $input) {
      inventoryLevels {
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

// Additional useful queries
export const GET_PRODUCT_BY_ID = gql`
  query GetProductById($id: ID!) {
    product(id: $id) {
      id
      title
      handle
      descriptionHtml
      productType
      vendor
      status
      tags
      seo {
        title
        description
      }
      variants(first: 10) {
        edges {
          node {
            id
            title
            price
            sku
            inventoryQuantity
            inventoryPolicy
            weight
            weightUnit
            selectedOptions {
              name
              value
            }
          }
        }
      }
      images(first: 10) {
        edges {
          node {
            id
            url
            altText
          }
        }
      }
      metafields(first: 20) {
        edges {
          node {
            id
            key
            namespace
            value
            type
          }
        }
      }
      collections(first: 5) {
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

export const GET_SHOP_INFO = gql`
  query GetShopInfo {
    shop {
      id
      name
      email
      currencyCode
      timezoneOffset
      plan {
        displayName
        partnerDevelopment
      }
    }
  }
`;