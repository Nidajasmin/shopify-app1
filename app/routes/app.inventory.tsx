import { useState } from 'react';
import { Card, Form, FormLayout, TextField, Button, Page } from '@shopify/polaris';
import { client } from '../lib/shopify';
import { UPDATE_INVENTORY } from '../lib/queries';

export default function UpdateInventory() {
  const [inventoryLevelId, setInventoryLevelId] = useState('');
  const [available, setAvailable] = useState('');

  const handleSubmit = async () => {
    try {
      const input = { inventoryLevelId, available: parseInt(available) };
      const data = await client.request(UPDATE_INVENTORY, { input });
      console.log('Inventory updated:', data);
      alert('Inventory updated!');
    } catch (err) {
      console.error(err);
      alert('Failed to update inventory');
    }
  };

  return (
    <Page title="Update Inventory">
      <Card padding="400">
        <Form onSubmit={handleSubmit}>
          <FormLayout>
            <TextField
              label="Inventory Level ID"
              value={inventoryLevelId}
              onChange={(v) => setInventoryLevelId(v)}
              autoComplete="off"
            />
            <TextField
              label="Available Quantity"
              value={available}
              onChange={(v) => setAvailable(v)}
              type="number"
              autoComplete="off"
            />
            <Button submit variant="primary">
              Update Inventory
            </Button>
          </FormLayout>
        </Form>
      </Card>
    </Page>
  );
}
