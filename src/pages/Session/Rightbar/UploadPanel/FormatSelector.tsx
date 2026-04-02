import type { Selection } from '@heroui/react';
import { Select, SelectItem } from '@heroui/react';
import React from 'react';
import { type FormatSelectorProps } from '../../../../types/upload.types';

export const FormatSelector: React.FC<FormatSelectorProps> = ({
  selectedFormat,
  onFormatChange,
  supportedFormats,
}) => {
  // Sort formats: active first, then inactive
  const sortedFormats = Object.entries(supportedFormats).sort((a, b) => {
    const [, configA] = a;
    const [, configB] = b;

    // Active formats come first
    if (configA.active && !configB.active) return -1;
    if (!configA.active && configB.active) return 1;
    return 0;
  });

  // Get disabled keys (inactive formats)
  const disabledKeys = sortedFormats
    .filter(([, config]) => !config.active)
    .map(([format]) => format);

  const handleSelectionChange = (keys: Selection) => {
    const selected = Array.from(keys)[0] as string;
    if (selected) {
      onFormatChange(selected);
    }
  };

  return (
    <Select
      label="Select Primary Format"
      placeholder="Select a format"
      selectedKeys={selectedFormat ? [selectedFormat] : []}
      onSelectionChange={handleSelectionChange}
      disabledKeys={disabledKeys}
      className="mb-4"
      classNames={{
        label: "text-sm font-medium",
      }}
      renderValue={(items) => {
        return items.map((item) => {
          const config = supportedFormats[item.key as string];
          return (
            <span key={item.key} className="text-gray-800">
              {config?.label || item.key}
            </span>
          );
        });
      }}
    >
      {sortedFormats.map(([format, config]) => (
        <SelectItem textValue={config.label || format} key={format}>
          {config.label || format}{!config.active ? " (Coming Soon)" : ""}
        </SelectItem>
      ))}
    </Select>
  );
};
