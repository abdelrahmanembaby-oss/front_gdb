import React from "react";
import { useDispatch, useSelector } from "react-redux";
import {
  updateLayerStyle,
  selectLayerStyles,
  type LayerStyle
} from "../../../../../../redux/slices/mapSlice";
import { Button, Input, Popover, PopoverContent, PopoverTrigger, Checkbox } from "@heroui/react";
import { FaPalette } from "react-icons/fa";

interface SymbologyEditorProps {
  assetId: string;
  defaultColor: string;
  /** Geometry types present in this layer's metadata (e.g. ["Polygon"], ["LineString"], ["Point", "Polygon"]) */
  geometryTypes?: string[];
}

const SymbologyEditor: React.FC<SymbologyEditorProps> = ({
  assetId,
  defaultColor,
  geometryTypes = [],
}) => {
  const dispatch = useDispatch();
  const layerStyles = useSelector(selectLayerStyles);
  const currentStyle = layerStyles[assetId] || {};

  const fillColor = currentStyle.fillColor || defaultColor;
  const fillOpacity = currentStyle.fillOpacity !== undefined ? currentStyle.fillOpacity : 0.4;
  const showFill = currentStyle.showFill !== undefined ? currentStyle.showFill : true;

  const strokeColor = currentStyle.strokeColor || fillColor;
  const strokeWidth = currentStyle.strokeWidth !== undefined ? currentStyle.strokeWidth : 1;
  const showStroke = currentStyle.showStroke !== undefined ? currentStyle.showStroke : true;

  const circleRadius = currentStyle.circleRadius !== undefined ? currentStyle.circleRadius : 5;

  // Identify which geometry families are present in this layer's sub-layers.
  // `.includes()` naturally handles Multi* variants (MultiPolygon → has "polygon", etc.)
  const hasPolygon = geometryTypes.some(g => g.toLowerCase().includes("polygon"));
  const hasLine = geometryTypes.some(g => g.toLowerCase().includes("line"));
  const hasPoint = geometryTypes.some(g => g.toLowerCase().includes("point"));

  // Show all controls when metadata isn't loaded yet OR when the type is unrecognized
  // (e.g. GeometryCollection, future unknowns). Better to show too much than too little.
  const showAll = geometryTypes.length === 0 || (!hasPolygon && !hasLine && !hasPoint);

  const showFillSection = showAll || hasPolygon || hasPoint;
  const showRadiusSection = showAll || hasPoint;
  // Label the border section "Stroke" only for pure line layers
  const borderLabel = !showAll && !hasPolygon && !hasPoint && hasLine ? "Stroke" : "Border";

  const handleChange = (style: Partial<LayerStyle>) => {
    dispatch(updateLayerStyle({ assetId, style }));
  };

  return (
    <Popover placement="right">
      <PopoverTrigger>
        <button
          className="p-1 hover:bg-gray-200 rounded-full transition-colors text-gray-500 hover:text-blue-600"
          title="Edit Symbology"
        >
          <FaPalette size={12} />
        </button>
      </PopoverTrigger>
      <PopoverContent>
        <div className="p-3 w-64 flex flex-col gap-4 bg-white">
          <h3 className="text-sm font-bold border-b pb-2 mb-1">Symbology Editor</h3>

          {/* Fill — polygon and point only */}
          {showFillSection && (
            <div className="flex flex-col gap-3">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Fill</label>
                <Checkbox
                  size="sm"
                  isSelected={showFill}
                  onValueChange={(val) => handleChange({ showFill: val })}
                >
                  <span className="text-[10px] text-gray-400">Show</span>
                </Checkbox>
              </div>

              {showFill && (
                <>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={fillColor}
                      onChange={(e) => handleChange({ fillColor: e.target.value })}
                      className="w-8 h-8 rounded cursor-pointer border-none p-0 bg-transparent"
                    />
                    <Input
                      size="sm"
                      variant="bordered"
                      className="flex-1"
                      value={fillColor}
                      onChange={(e) => handleChange({ fillColor: e.target.value })}
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-medium text-gray-400 uppercase">Opacity</span>
                      <span className="text-xs font-medium bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
                        {Math.round(fillOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step="0.01"
                      value={fillOpacity}
                      onChange={(e) => handleChange({ fillOpacity: parseFloat(e.target.value) })}
                      className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                    />
                  </div>
                </>
              )}
            </div>
          )}

          {/* Border / Stroke — always shown */}
          <div className={`flex flex-col gap-3 ${showFillSection ? "border-t pt-3" : ""}`}>
            <div className="flex justify-between items-center">
              <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                {borderLabel}
              </label>
              <Checkbox
                size="sm"
                isSelected={showStroke}
                onValueChange={(val) => handleChange({ showStroke: val })}
              >
                <span className="text-[10px] text-gray-400">Show</span>
              </Checkbox>
            </div>

            {showStroke && (
              <>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={strokeColor}
                    onChange={(e) => handleChange({ strokeColor: e.target.value })}
                    className="w-8 h-8 rounded cursor-pointer border-none p-0 bg-transparent"
                  />
                  <Input
                    size="sm"
                    variant="bordered"
                    className="flex-1"
                    value={strokeColor}
                    onChange={(e) => handleChange({ strokeColor: e.target.value })}
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-medium text-gray-400 uppercase">Width</span>
                    <span className="text-xs font-medium bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
                      {strokeWidth}px
                    </span>
                  </div>
                  <input
                    type="range"
                    min="0.5"
                    max="10"
                    step="0.5"
                    value={strokeWidth}
                    onChange={(e) => handleChange({ strokeWidth: parseFloat(e.target.value) })}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                </div>
              </>
            )}
          </div>

          {/* Point Radius — point layers only */}
          {showRadiusSection && (
            <div className="flex flex-col gap-1.5 border-t pt-3">
              <div className="flex justify-between items-center">
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  Point Radius
                </label>
                <span className="text-xs font-medium bg-gray-100 px-1.5 py-0.5 rounded text-gray-600">
                  {circleRadius}px
                </span>
              </div>
              <input
                type="range"
                min="1"
                max="20"
                step="1"
                value={circleRadius}
                onChange={(e) => handleChange({ circleRadius: parseFloat(e.target.value) })}
                className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
              />
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              size="sm"
              variant="flat"
              color="danger"
              onPress={() => dispatch(updateLayerStyle({
                assetId,
                style: {
                  fillColor: undefined,
                  fillOpacity: undefined,
                  showFill: undefined,
                  strokeColor: undefined,
                  strokeWidth: undefined,
                  showStroke: undefined,
                  circleRadius: undefined,
                },
              }))}
            >
              Reset
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default SymbologyEditor;
