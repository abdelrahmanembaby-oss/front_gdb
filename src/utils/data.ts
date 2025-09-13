export const toolCallArgsToHide = ["session_id"];

export const genericStreamErrorMessage =
  "Sorry, I'm having trouble generating a response right now. Please try again in a moment.";

export const SUPPORTED_FORMATS: Record<
  string,
  { primaryExt: string; required: string[]; optional: string[] }
> = {
  Shapefile: {
    primaryExt: ".shp",
    required: [".shx", ".dbf", ".prj"],
    optional: [
      ".sbn",
      ".sbx",
      ".fbn",
      ".fbx",
      ".ain",
      ".aih",
      ".atx",
      ".ixs",
      ".mxs",
      ".xml",
      ".cpg",
    ],
  },
  GeoJSON: {
    primaryExt: ".geojson",
    required: [],
    optional: [],
  },
  KML: { primaryExt: ".kml", required: [], optional: [] },
  GPKG: { primaryExt: ".gpkg", required: [], optional: [] },
  "Raster (GeoTIFF)": { primaryExt: ".tif", required: [], optional: [".tfw"] },
  NetCDF: { primaryExt: ".nc", required: [], optional: [] },
  ZARR: { primaryExt: ".zarr", required: [], optional: [] },
  Parquet: { primaryExt: ".parquet", required: [], optional: [] },
  CSV: { primaryExt: ".csv", required: [], optional: [] },
  XYZ: { primaryExt: ".xyz", required: [], optional: [] },
};
