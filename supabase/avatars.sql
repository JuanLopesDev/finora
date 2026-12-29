-- Aplicar no SQL Editor do Supabase após migrations/0004_profiles.sql.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('avatars','avatars',false,3145728,ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=3145728,allowed_mime_types=EXCLUDED.allowed_mime_types;
CREATE POLICY finora_avatar_read ON storage.objects FOR SELECT TO authenticated
 USING(bucket_id='avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);
CREATE POLICY finora_avatar_insert ON storage.objects FOR INSERT TO authenticated
 WITH CHECK(bucket_id='avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);
CREATE POLICY finora_avatar_delete ON storage.objects FOR DELETE TO authenticated
 USING(bucket_id='avatars' AND (storage.foldername(name))[1]=(select auth.uid())::text);
