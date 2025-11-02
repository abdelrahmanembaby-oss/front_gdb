import { useSelector } from "react-redux";
import { selectSelectedLayers } from "../../../../../../redux/slices/mapSlice";
import ThematicLayer from "./ThematicLayer";

const ThematicLayers = () => {
  const selectedLayers = useSelector(selectSelectedLayers)
  const thematicLayers = selectedLayers.filter(
    (l) => l.layerType === "thematic"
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
