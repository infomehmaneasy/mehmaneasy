update public.site_media
set media = jsonb_set(media, '{collections,Classic}', to_jsonb('/classic%20.webp'::text))
where id = 'discovery'
  and media #>> '{collections,Classic}' =
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?auto=format&fit=crop&w=1100&q=85';

update public.site_media
set media = jsonb_set(media, '{collections,Easy}', to_jsonb('/easy%20collection.webp'::text))
where id = 'discovery'
  and media #>> '{collections,Easy}' =
    'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1100&q=85';

update public.site_media
set media = jsonb_set(media, '{collections,Royal}', to_jsonb('/royal.webp'::text))
where id = 'discovery'
  and media #>> '{collections,Royal}' =
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?auto=format&fit=crop&w=1100&q=85';
