/**
 * Dev-only Predictions page with a variant switcher (?variant=a|b|c|d|original). Mounted from
 * `app/routes.tsx` behind `import.meta.env.DEV`, so none of this ships in a production build.
 * Each variant also sets <html data-variant>, which its tokens.css uses to retheme the shared
 * header and chat so the whole screen can be judged, not just the panel.
 */
import { useEffect } from "react";
import { useSearchParams } from "react-router";
import { ScoutPage } from "../../pages/ScoutPage";
import "./lab.css";
import { Switcher } from "./Switcher";
import { readVariant, type VariantId } from "./variants";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";
import { VariantD } from "./VariantD";

const PAGES: Record<VariantId, () => React.JSX.Element> = {
  original: ScoutPage,
  a: VariantA,
  b: VariantB,
  c: VariantC,
  d: VariantD,
};

export default function DesignLab() {
  const [params, setParams] = useSearchParams();
  const variant = readVariant(`?${params.toString()}`);

  useEffect(() => {
    const html = document.documentElement;
    if (variant === "original") delete html.dataset.variant;
    else html.dataset.variant = variant;
    return () => {
      delete html.dataset.variant;
    };
  }, [variant]);

  const Page = PAGES[variant];
  return (
    <>
      <Page key={variant} />
      <Switcher
        current={variant}
        onChange={(v) => {
          setParams(
            (p) => {
              if (v === "original") p.delete("variant");
              else p.set("variant", v);
              return p;
            },
            { replace: true },
          );
        }}
      />
    </>
  );
}
