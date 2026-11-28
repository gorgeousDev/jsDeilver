import storeOverridesCss from "../styles/store-overrides.css";
import { initHomeSliderLayout } from "../core/home-slider-layout.js";

export function initStoreStyleOverrides({ dom, styles, window }) {
  const removeStyles = styles.add("akkad-v2-store-overrides-css", storeOverridesCss);
  const stopLayouts = initHomeSliderLayout({ dom, window });
  return () => {
    stopLayouts();
    removeStyles();
  };
}
