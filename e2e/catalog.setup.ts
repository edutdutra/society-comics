import { test as setup } from "@playwright/test";
import { useDefaultCatalog } from "./support/catalog";

setup("Catalog com as Publications de teste", async () => {
  await useDefaultCatalog();
});
