// lib/shopify.ts
import { GraphQLClient } from 'graphql-request';

export const client = new GraphQLClient('/api/graphql', {
  headers: {
    'Content-Type': 'application/json',
  },
});
