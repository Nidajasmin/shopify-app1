import React, { useState } from 'react';
import {
  AppProvider,
  Page,
  Layout,
  Card,
  DataTable,
  Button,
  Icon,
  Badge,
  ButtonGroup,
  TextField,
  Select,
  Modal,
  TextContainer,
  Checkbox,
  Popover,
  ActionList,
  Frame,
  Navigation,
  TopBar,
  Toast,
  Spinner,
  Banner,
  InlineStack,
  BlockStack,
  Text
} from '@shopify/polaris';
import {
  HomeIcon,
  OrderIcon,
  ProductIcon,
  CollectionIcon,
  ProfileIcon,
 
  MarketsIcon,
  DiscountIcon,
  AppsIcon,
  SettingsIcon,
  MenuHorizontalIcon,
  SortIcon,
  EditIcon,
  ViewIcon,
  CheckIcon,
  DisabledIcon,
  PlusIcon,
  SearchIcon,
  FilterIcon,
  ChevronDownIcon,
  StarIcon,
  ClockIcon
} from '@shopify/polaris-icons';

// Define types for our data
interface Collection {
  id: string;
  status: 'enabled' | 'disabled';
  type: 'manual' | 'automated';
  name: string;
  products: number;
  lastSorted: string;
  hasCustomRules: boolean;
  hasFeaturedProducts: boolean;
}

// Dummy data for collections
const initialCollections: Collection[] = [
  { id: '1', status: 'enabled', type: 'manual', name: 'All', products: 120, lastSorted: '2025-10-27 03:07', hasCustomRules: true, hasFeaturedProducts: false },
  { id: '2', status: 'enabled', type: 'automated', name: 'Bestsellers', products: 45, lastSorted: '2025-10-27 03:07', hasCustomRules: true, hasFeaturedProducts: true },
  { id: '3', status: 'enabled', type: 'manual', name: 'electronic items', products: 78, lastSorted: '2025-10-27 03:07', hasCustomRules: false, hasFeaturedProducts: false },
  { id: '4', status: 'disabled', type: 'automated', name: 'Men\'s Shirt', products: 32, lastSorted: '2025-10-26 14:30', hasCustomRules: true, hasFeaturedProducts: false },
  { id: '5', status: 'enabled', type: 'manual', name: 'Summer Collection', products: 56, lastSorted: '2025-10-25 09:15', hasCustomRules: false, hasFeaturedProducts: true },
  { id: '6', status: 'enabled', type: 'automated', name: 'New Arrivals', products: 24, lastSorted: '2025-10-27 01:45', hasCustomRules: true, hasFeaturedProducts: false },
];

const BestsellersResortApp = () => {
  const [collections, setCollections] = useState<Collection[]>(initialCollections);
  const [searchValue, setSearchValue] = useState('');
  const [filterStatus, setFilterStatus] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [activeModal, setActiveModal] = useState<'sort' | 'edit' | 'customize' | null>(null);
  const [selectedCollection, setSelectedCollection] = useState<Collection | null>(null);
  const [showToast, setShowToast] = useState(false);
  const [toastMessage, setToastMessage] = useState('');
  const [popoverActive, setPopoverActive] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [mobileNavigationActive, setMobileNavigationActive] = useState(false);

  // Toggle collection status
  const toggleCollectionStatus = (id: string) => {
    setCollections(collections.map(collection => 
      collection.id === id 
        ? { ...collection, status: collection.status === 'enabled' ? 'disabled' : 'enabled' }
        : collection
    ));
    setToastMessage('Collection status updated');
    setShowToast(true);
  };

  // Handle sort products
  const handleSortProducts = (collection: Collection) => {
    setSelectedCollection(collection);
    setActiveModal('sort');
  };

  // Handle edit collection
  const handleEditCollection = (collection: Collection) => {
    setSelectedCollection(collection);
    setActiveModal('edit');
  };

  // Handle customize sorting rules
  const handleCustomizeRules = (collection: Collection) => {
    setSelectedCollection(collection);
    setActiveModal('customize');
  };

  // Filter collections based on search and filters
  const filteredCollections = collections.filter(collection => {
    const matchesSearch = collection.name.toLowerCase().includes(searchValue.toLowerCase());
    const matchesStatus = filterStatus === 'all' || collection.status === filterStatus;
    const matchesType = filterType === 'all' || collection.type === filterType;
    return matchesSearch && matchesStatus && matchesType;
  });

  // Prepare table rows
  const rows = filteredCollections.map(collection => [
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Checkbox
        label=""
        checked={collection.status === 'enabled'}
        onChange={() => toggleCollectionStatus(collection.id)}
      />
    </div>,
    <Badge progress={collection.type === 'manual' ? 'incomplete' : 'complete'}>
      {collection.type}
    </Badge>,
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Text as="strong">{collection.name}</Text>
      {collection.hasCustomRules && (
        <div style={{ marginLeft: '8px' }}>
          <Popover
            active={popoverActive && selectedCollection?.id === collection.id}
            activator={
              <Button
                variant="plain"
                icon={SortIcon}
                onClick={() => {
                  setSelectedCollection(collection);
                  setPopoverActive(true);
                }}
              />
            }
            onClose={() => setPopoverActive(false)}
          >
            <ActionList
              items={[
                {
                  content: 'Collection uses custom sorting rules.',
                  icon: CheckIcon
                }
              ]}
            />
          </Popover>
        </div>
      )}
      {collection.hasFeaturedProducts && (
        <div style={{ marginLeft: '8px' }}>
          <Popover
            active={popoverActive && selectedCollection?.id === collection.id}
            activator={
              <Button
                variant="plain"
                icon={StarIcon}
                onClick={() => {
                  setSelectedCollection(collection);
                  setPopoverActive(true);
                }}
              />
            }
            onClose={() => setPopoverActive(false)}
          >
            <ActionList
              items={[
                {
                  content: 'Collection has featured products.',
                  icon: StarIcon
                }
              ]}
            />
          </Popover>
        </div>
      )}
    </div>,
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Text as="span">{collection.products} products</Text>
    </div>,
    <div style={{ display: 'flex', alignItems: 'center' }}>
      <Text as="span">{collection.lastSorted}</Text>
    </div>,
    <InlineStack gap="200">
      <Button
        variant="plain"
        icon={SortIcon}
        onClick={() => handleSortProducts(collection)}
      >
        Sort
      </Button>
      <Button
        variant="plain"
        icon={EditIcon}
        onClick={() => handleEditCollection(collection)}
      >
        Edit
      </Button>
      <Button
        variant="plain"
        icon={ViewIcon}
        onClick={() => {
          setToastMessage(`Opening ${collection.name} in Shopify admin`);
          setShowToast(true);
        }}
      >
        View
      </Button>
    </InlineStack>
  ]);

  // Navigation menu
  const navigation = (
    <Navigation location="/">
      <Navigation.Section
        items={[
          {
            label: 'Home',
            icon: HomeIcon,
            url: '#'
          },
          {
            label: 'Orders',
            icon: OrderIcon,
            url: '#'
          },
          {
            label: 'Products',
            icon: ProductIcon,
            url: '#'
          },
          {
            label: 'Collections',
            icon: CollectionIcon,
            url: '#',
            selected: true
          },
          {
            label: 'Customers',
            icon: ProfileIcon,
            url: '#'
          },
          
          {
            label: 'Marketing',
            icon: MarketsIcon,
            url: '#'
          },
          {
            label: 'Discounts',
            icon: DiscountIcon,
            url: '#'
          },
          {
            label: 'Apps',
            icon: AppsIcon,
            url: '#',
            subNavigationItems: [
              {
                label: 'Bestsellers reSort',
                url: '#'
              }
            ]
          },
          {
            label: 'Settings',
            icon: SettingsIcon,
            url: '#'
          }
        ]}
      />
    </Navigation>
  );

  // Top bar
  const topBar = (
    <TopBar
      showNavigationToggle
      onNavigationToggle={() => setMobileNavigationActive(!mobileNavigationActive)}
      searchField={
        <TopBar.SearchField
          onChange={setSearchValue}
          value={searchValue}
          placeholder="Search collections"
        />
      }
    />
  );

  // Modals
  const modals = (
    <>
      {/* Sort Products Modal */}
      <Modal
        open={activeModal === 'sort'}
        onClose={() => setActiveModal(null)}
        title={`Re-sort products in ${selectedCollection?.name}`}
        primaryAction={{
          content: 'Re-sort now',
          onAction: () => {
            setIsLoading(true);
            setTimeout(() => {
              setIsLoading(false);
              setActiveModal(null);
              setToastMessage(`Products in ${selectedCollection?.name} have been re-sorted`);
              setShowToast(true);
            }, 1500);
          },
          loading: isLoading
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: () => setActiveModal(null)
          }
        ]}
      >
        <Modal.Section>
          <TextContainer>
            <p>This will re-sort all products in the "{selectedCollection?.name}" collection according to your current sorting rules.</p>
            <p>Last sorted: {selectedCollection?.lastSorted}</p>
          </TextContainer>
        </Modal.Section>
      </Modal>

      {/* Edit Collection Modal */}
      <Modal
        open={activeModal === 'edit'}
        onClose={() => setActiveModal(null)}
        title={`Edit ${selectedCollection?.name}`}
        primaryAction={{
          content: 'Save',
          onAction: () => {
            setActiveModal(null);
            setToastMessage(`Collection ${selectedCollection?.name} has been updated`);
            setShowToast(true);
          }
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: () => setActiveModal(null)
          }
        ]}
      >
        <Modal.Section>
          <TextContainer>
            <TextField
              label="Collection name"
              value={selectedCollection?.name || ''}
              onChange={() => {}}
              autoComplete="off"
            />
            <Select
              label="Collection type"
              options={[
                {label: 'Manual', value: 'manual'},
                {label: 'Automated', value: 'automated'}
              ]}
              value={selectedCollection?.type || ''}
              onChange={() => {}}
            />
          </TextContainer>
        </Modal.Section>
      </Modal>

      {/* Customize Sorting Rules Modal */}
      <Modal
        open={activeModal === 'customize'}
        onClose={() => setActiveModal(null)}
        title={`Customize sorting rules for ${selectedCollection?.name}`}
        primaryAction={{
          content: 'Save',
          onAction: () => {
            setActiveModal(null);
            setToastMessage(`Sorting rules for ${selectedCollection?.name} have been updated`);
            setShowToast(true);
          }
        }}
        secondaryActions={[
          {
            content: 'Cancel',
            onAction: () => setActiveModal(null)
          }
        ]}
      >
        <Modal.Section>
          <TextContainer>
            <p>Customize sorting rules & set featured products for this collection.</p>
            <Checkbox
              label="Use custom sorting rules"
              checked={selectedCollection?.hasCustomRules}
              onChange={() => {}}
            />
            <Checkbox
              label="Set featured products"
              checked={selectedCollection?.hasFeaturedProducts}
              onChange={() => {}}
            />
          </TextContainer>
        </Modal.Section>
      </Modal>
    </>
  );

  return (
    <AppProvider i18n={{}}>
      <Frame
        topBar={topBar}
        navigation={navigation}
        showMobileNavigation={mobileNavigationActive}
        onNavigationDismiss={() => setMobileNavigationActive(false)}
      >
        <Page
          title="Collections"
          subtitle="Manage your product collections and sorting rules"
          primaryAction={{
            content: 're - Sort Products Now',
            onAction: () => {
              setIsLoading(true);
              setTimeout(() => {
                setIsLoading(false);
                setToastMessage('All collections have been re-sorted');
                setShowToast(true);
              }, 1500);
            },
            loading: isLoading,
            icon: SortIcon
          }}
        >
          <Layout>
            <Layout.Section>
              <Card>
                <div style={{ padding: '16px' }}>
                  <InlineStack gap="400" align="space-between">
                    <InlineStack gap="400">
                      <TextField
                        placeholder="Search collections"
                        value={searchValue}
                        onChange={setSearchValue}
                        prefix={<Icon source={SearchIcon} />}
                        clearButton
                        onClearButtonClick={() => setSearchValue('')}
                        autoComplete="off"
                        label=""
                      />
                      <Select
                        label="Status"
                        labelHidden
                        options={[
                          {label: 'All Status', value: 'all'},
                          {label: 'Enabled', value: 'enabled'},
                          {label: 'Disabled', value: 'disabled'}
                        ]}
                        value={filterStatus}
                        onChange={setFilterStatus}
                      />
                      <Select
                        label="Type"
                        labelHidden
                        options={[
                          {label: 'All Types', value: 'all'},
                          {label: 'Manual', value: 'manual'},
                          {label: 'Automated', value: 'automated'}
                        ]}
                        value={filterType}
                        onChange={setFilterType}
                      />
                    </InlineStack>
                    <Button icon={PlusIcon}>Add Collection</Button>
                  </InlineStack>
                </div>
                <DataTable
                  columnContentTypes={[
                    'text',
                    'text',
                    'text',
                    'text',
                    'text',
                    'text'
                  ]}
                  headings={[
                    'Status',
                    'Type',
                    'Collection',
                    'Products',
                    'Last Sorted',
                    'Actions'
                  ]}
                  rows={rows}
                />
              </Card>
            </Layout.Section>
            
            <Layout.Section variant="oneThird">
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Sorting Information</Text>
                  <Text as="p">
                    <Text as="strong">Bestsellers reSort</Text> helps you organize your product collections with custom sorting rules.
                  </Text>
                  <Text as="p">
                    Collections with custom sorting rules will be automatically sorted based on your preferences.
                  </Text>
                  <Button
                    variant="plain"
                    onClick={() => {
                      setToastMessage('Opening documentation');
                      setShowToast(true);
                    }}
                  >
                    Learn more
                  </Button>
                </BlockStack>
              </Card>
              
              <Card>
                <BlockStack gap="400">
                  <Text as="h2" variant="headingMd">Quick Actions</Text>
                  <Button
                    icon={SortIcon}
                    onClick={() => {
                      setIsLoading(true);
                      setTimeout(() => {
                        setIsLoading(false);
                        setToastMessage('All collections have been re-sorted');
                        setShowToast(true);
                      }, 1500);
                    }}
                  >
                    Re-sort All Collections
                  </Button>
                  <Button
                    icon={StarIcon}
                    onClick={() => {
                      setToastMessage('Opening featured products');
                      setShowToast(true);
                    }}
                  >
                    Manage Featured Products
                  </Button>
                  <Button
                    icon={ClockIcon}
                    onClick={() => {
                      setToastMessage('Opening sorting schedule');
                      setShowToast(true);
                    }}
                  >
                    Set Sorting Schedule
                  </Button>
                </BlockStack>
              </Card>
            </Layout.Section>
          </Layout>
        </Page>
        
        {modals}
        
        {showToast && (
          <Toast
            content={toastMessage}
            onDismiss={() => setShowToast(false)}
          />
        )}
      </Frame>
    </AppProvider>
  );
};

export default BestsellersResortApp;