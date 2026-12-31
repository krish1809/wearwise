import { useRouter } from "expo-router";
import ExternalLink from "lucide-react-native/icons/external-link";
import { useState } from "react";
import { Linking, Modal, Platform, View } from "react-native";

import { problemFrom } from "../api/errors";
import {
  Alert,
  AppText,
  Button,
  SheetContent,
  Skeleton,
  toast,
} from "../components";
import { formatRupees } from "../lib/money";
import { lowerFirst } from "../lib/text";
import { useTheme } from "../theme";
import { Picture } from "./PieceRow";
import {
  type CatalogProduct,
  type ShopTarget,
  useAddFromCatalog,
  useShop,
} from "./shopping";

/** Opens a shop's page in the phone's browser, or its app when the phone has it. */
export async function openShop(
  url: string,
  onFail: (message: string) => void = toast.error,
) {
  try {
    await Linking.openURL(url);
  } catch {
    onFail("Couldn't open that page.");
  }
}

/**
 * Where to find something: each shop's own search for it, the person's usual spend as a guide,
 * and demo products when a catalogue is loaded, marked as not for sale. Mounted only while open.
 */
export function ShopSheet({
  target,
  name,
  onClose,
}: {
  target: ShopTarget;
  name: string;
  onClose: () => void;
}) {
  const { colors, space } = useTheme();
  const router = useRouter();
  const shop = useShop(target);
  // Shown in the sheet: on Android, a message at the top of the app is behind it.
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <Modal
      visible
      animationType="slide"
      presentationStyle={Platform.OS === "ios" ? "pageSheet" : "fullScreen"}
      onRequestClose={onClose}
    >
      <SheetContent
        title={`Find ${lowerFirst(name)}`}
        actions={<Button label="Close" variant="secondary" onPress={onClose} />}
      >
        <AppText color="ink-soft">
          WearWise doesn&apos;t sell anything. Search a shop, and paste the link
          of one you like to see what it would add.
        </AppText>
        {shop.isError && !shop.data ? (
          <>
            <Alert tone="error">{problemFrom(shop.error).message}</Alert>
            <Button
              label="Try again"
              variant="secondary"
              onPress={() => void shop.refetch()}
            />
          </>
        ) : !shop.data ? (
          <View accessible accessibilityLabel="Loading the shops">
            <Skeleton height={160} />
          </View>
        ) : (
          <>
            {problem && <Alert tone="error">{problem}</Alert>}
            <AppText variant="label" accessibilityRole="header">
              Search the shops for “{shop.data.query}”
            </AppText>
            {shop.data.price_cap !== null && (
              <AppText variant="small" color="ink-soft">
                Look for under {formatRupees(shop.data.price_cap)}: your usual
                spend on {shop.data.group_name.toLowerCase()}.
              </AppText>
            )}
            {shop.data.links.map((link) => (
              <Button
                key={link.shop_id}
                label={link.shop}
                accessibilityLabel={`${link.shop}, opens outside WearWise`}
                variant="secondary"
                icon={<ExternalLink size={20} color={colors["ink-soft"]} />}
                onPress={() => {
                  setProblem(null);
                  void openShop(link.url, setProblem);
                }}
              />
            ))}
            <AppText variant="small" style={{ marginTop: space[2] }}>
              Found one? Paste its link to check it against your wardrobe.
            </AppText>
            <Button
              label="Paste its link"
              onPress={() => {
                onClose();
                router.push("/shopping/new");
              }}
            />
            {shop.data.products !== null && (
              <Demo products={shop.data.products} />
            )}
          </>
        )}
      </SheetContent>
    </Modal>
  );
}

function Demo({ products }: { products: CatalogProduct[] }) {
  const { space } = useTheme();
  const add = useAddFromCatalog();
  const [added, setAdded] = useState<string[]>([]);
  const [problem, setProblem] = useState<string | null>(null);

  async function addProduct(product: CatalogProduct) {
    setProblem(null);
    try {
      await add.mutateAsync(product.id);
      setAdded((current) => [...current, product.id]);
    } catch (error) {
      setProblem(problemFrom(error).message);
    }
  }

  return (
    <View style={{ gap: space[2], marginTop: space[2] }}>
      <AppText variant="label" accessibilityRole="header">
        From the demo catalogue
      </AppText>
      <AppText variant="small" color="ink-soft">
        Example products from an open dataset, not for sale and without prices,
        ranked by what each would add to your wardrobe.
      </AppText>
      {problem && <Alert tone="error">{problem}</Alert>}
      {products.length === 0 && (
        <AppText variant="small" color="ink-soft">
          Nothing of this kind in the catalogue that you don&apos;t already
          have.
        </AppText>
      )}
      {products.map((product) => (
        <View
          key={product.id}
          style={{ flexDirection: "row", alignItems: "center", gap: space[2] }}
        >
          <Picture
            name={product.title}
            piece={{
              category_id: product.category_id,
              color_primary: "",
              color_hex: product.hex,
              image_url: product.image_url,
            }}
            familyHex={new Map()}
            size={56}
          />
          <View style={{ flex: 1 }}>
            <AppText numberOfLines={2}>{product.title}</AppText>
            <AppText variant="caption" color="ink-soft">
              {`Demo · ${
                product.coverage_gain > 0
                  ? `${product.new_outfits} new good ${product.new_outfits === 1 ? "outfit" : "outfits"} where you're short`
                  : "Adds nothing where you're short"
              }${
                product.closest && product.redundancy >= 0.6
                  ? `; close to your ${lowerFirst(product.closest)}`
                  : ""
              }`}
            </AppText>
          </View>
          {added.includes(product.id) ? (
            <AppText variant="small" accessibilityLiveRegion="polite">
              On your list
            </AppText>
          ) : (
            <Button
              label="Add"
              accessibilityLabel={`Add ${product.title} to your list`}
              variant="secondary"
              disabled={add.isPending}
              onPress={() => void addProduct(product)}
            />
          )}
        </View>
      ))}
    </View>
  );
}
