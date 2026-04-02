import { useSelector } from "react-redux";
import { selectThematicLayers } from "../../../../../../redux/slices/mapSlice";
import ThematicLayer from "./ThematicLayer";

const ThematicLayers = () => {
  const thematicLayers = useSelector(selectThematicLayers);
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
