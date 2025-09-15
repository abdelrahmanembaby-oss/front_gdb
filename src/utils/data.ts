export const toolCallArgsToHide = ["session_id"];

export const genericStreamErrorMessage =
  "Sorry, I'm having trouble generating a response right now. Please try again in a moment.";

export const SUPPORTED_FORMATS: Record<
  string,
  {
    primaryExt: string;
    required: string[];
    optional?: string[];
    isDirectory?: boolean;
  }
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
  NetCDF: { primaryExt: ".nc", required: [] },
  ZARR: { primaryExt: ".zarr", required: [] },
  Parquet: { primaryExt: ".parquet", required: [] },
  CSV: { primaryExt: ".csv", required: [] },
  XYZ: { primaryExt: ".xyz", required: [], isDirectory: true },
};
