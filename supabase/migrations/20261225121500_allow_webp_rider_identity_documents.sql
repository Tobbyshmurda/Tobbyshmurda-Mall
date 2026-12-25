-- Keep private identity storage aligned with the accepted rider upload types.
update storage.buckets
set allowed_mime_types = array['image/jpeg','image/png','image/webp','application/pdf']::text[]
where id = 'vendor-verification';
