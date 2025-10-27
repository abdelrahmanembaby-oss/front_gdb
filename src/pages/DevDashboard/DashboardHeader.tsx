import { Button, Link, Select, SelectItem } from "@heroui/react";
import { FaCode, FaHome, FaProjectDiagram } from "react-icons/fa";

interface DashboardHeaderProps {
  codeType: "tool" | "workflow";
  onCodeTypeChange: (type: "tool" | "workflow") => void;
}

export default function DashboardHeader({ codeType, onCodeTypeChange }: DashboardHeaderProps) {

  return (
    <div className="mb-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <Button
            startContent={<FaHome />}
            href="/"
            variant="flat"
            className="bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all"
            as={Link}
          >
            Home
          </Button>
          <div>
            <h1 className="text-4xl font-bold text-slate-800 mb-2">
              Developer Dashboard
            </h1>
            <p className="text-slate-600">
              Manage and monitor your Python code repository
            </p>
          </div>
        </div>

        <Select
          size="lg"
          label="Code Type"
          selectedKeys={[codeType]}
          onChange={(e) => onCodeTypeChange(e.target.value as "tool" | "workflow")}
          renderValue={(selectedKeys) => {
            const selected = selectedKeys[0].key;
            return (
              <div className="flex items-center gap-2">
                {selected === "tool" ? (
                  <FaCode className="text-slate-600" />
                ) : (
                  <FaProjectDiagram className="text-slate-600" />
                )}
                <span>{selected === "tool" ? "Tools" : "Workflows"}</span>
              </div>
            );
          }}
          className="w-[200px]"
          classNames={{
            trigger:
              "bg-white shadow-sm border border-slate-200 hover:border-slate-300 transition-all",
          }}
        >
          <SelectItem key="tool">
            <div className="flex items-center gap-2">
              <FaCode className="text-slate-600" />
              <span>Tools</span>
            </div>
          </SelectItem>
          <SelectItem key="workflow">
            <div className="flex items-center gap-2">
              <FaProjectDiagram className="text-slate-600" />
              <span>Workflows</span>
            </div>
          </SelectItem>
        </Select>
      </div>
    </div>
  );
}
