CREATE POLICY "Public can read thumbnails1" ON storage.objects FOR SELECT TO public USING (bucket_id = 'thumbnails1');

CREATE POLICY "Service role manages thumbnail objects" ON storage.objects FOR ALL TO service_role USING (bucket_id IN ('thumbnails', 'thumbnails1')) WITH CHECK (bucket_id IN ('thumbnails', 'thumbnails1'));