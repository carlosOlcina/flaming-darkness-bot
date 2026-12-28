# asset-importer

CLI Rust reservada al futuro procesamiento masivo de imágenes de Albion y subida a S3. Requiere Cargo únicamente para sus comandos explícitos.

- `pnpm --filter @flaming-darkness/asset-importer cargo:build`
- `pnpm --filter @flaming-darkness/asset-importer cargo:test`
- `pnpm --filter @flaming-darkness/asset-importer cargo:run --help`

El entorno local proporciona RustFS compatible con S3 en `http://127.0.0.1:9000` y una consola web en `http://127.0.0.1:9001/rustfs/console/auth/login/`. Desde la raíz, utiliza `docker compose up -d --wait`, las credenciales ficticias y el cliente rclone efímero descritos en el [README raíz](../../README.md). Esta infraestructura no define todavía la interfaz ni la configuración de la futura CLI.
