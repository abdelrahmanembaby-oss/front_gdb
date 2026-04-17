const hashString = (value: string) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash.toString(36);
};

export const buildTableSchemaKey = (assetId: string, columns: string[]) => {
  const signature = hashString(columns.join("\u001f"));
  return `${assetId}:${columns.length}:${signature}`;
};
