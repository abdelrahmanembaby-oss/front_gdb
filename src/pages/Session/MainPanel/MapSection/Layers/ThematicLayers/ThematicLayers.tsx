import { useSelector } from "react-redux";
import { selectSelectedLayers } from "../../../../../../redux/slices/mapSlice";
import { LayerType } from "@/constants/layerTypes";
import ThematicLayer from "./ThematicLayer";

const ThematicLayers = () => {
  const selectedLayers = useSelector(selectSelectedLayers)
  const thematicLayers = selectedLayers.filter(
    (l) => l.layerType === LayerType.THEMATIC
  );
  if (thematicLayers.length === 0) return null;

  return (
    <>
      {thematicLayers.map((layer) => (
        <ThematicLayer key={layer.mapConfig?.id} layer={layer} />
      ))}
    </>
  );
};

export default ThematicLayers;
