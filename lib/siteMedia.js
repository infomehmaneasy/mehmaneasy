const LEGACY_COLLECTION_MEDIA = {
  Classic:
    "https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1100&q=85",
  Easy:
    "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=85",
  Royal:
    "https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1100&q=85",
};

export const DEFAULT_SITE_MEDIA = {
  collections: {
    Classic: "/classic%20.webp",
    Easy: "/easy%20collection.webp",
    Royal: "/royal.webp",
  },
  destinations: {
    "North Goa":
      "https://images.unsplash.com/photo-1512343879784-a960bf40e7f2?auto=format&fit=crop&w=900&q=85",
    "South Goa":
      "https://images.unsplash.com/photo-1500375592092-40eb2168fd21?auto=format&fit=crop&w=900&q=85",
    Candolim:
      "https://images.unsplash.com/photo-1571896349842-33c89424de2d?auto=format&fit=crop&w=900&q=85",
    Arambol:
      "https://images.unsplash.com/photo-1473116763249-2fee01ff3a91?auto=format&fit=crop&w=900&q=85",
    Assagao:
      "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=900&q=85",
    Mumbai:
      "https://images.unsplash.com/photo-1570168007204-dfb528c6958f?auto=format&fit=crop&w=900&q=85",
  },
};

export function getCollectionMedia(savedCollections = {}) {
  const collections = { ...DEFAULT_SITE_MEDIA.collections, ...savedCollections };
  for (const [name, legacyUrl] of Object.entries(LEGACY_COLLECTION_MEDIA)) {
    if (collections[name] === legacyUrl) {
      collections[name] = DEFAULT_SITE_MEDIA.collections[name];
    }
  }
  return collections;
}
