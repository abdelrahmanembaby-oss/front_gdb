import { Card, CardBody } from "@heroui/react";
import { FaChartLine, FaCode, FaFileCode, FaProjectDiagram } from "react-icons/fa";

interface StatsCardsProps {
  codeType: "tool" | "workflow";
  total: number;
  currentPage: number;
  totalPages: number;
  itemsShowing: number;
}

export default function StatsCards({ 
  codeType, 
  total, 
  currentPage, 
  totalPages, 
  itemsShowing 
}: StatsCardsProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <Card className="bg-white shadow-sm border border-slate-200 hover:shadow-md transition-all">
        <CardBody className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-500 text-xs font-medium mb-0.5">
                Total {codeType === "tool" ? "Tools" : "Workflows"}
              </p>
              <p className="text-slate-800 text-2xl font-bold">{total}</p>
            </div>
            <div className="bg-slate-100 p-3 rounded-lg">
              {codeType === "tool" ?
                <FaCode size={22} className="text-slate-600" /> :
                <FaProjectDiagram size={22} className="text-slate-600" />
              }
            </div>
          </div>
        </CardBody>
      </Card>

      <Card className="bg-white shadow-sm border border-slate-200 hover:shadow-md transition-all">
        <CardBody className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-500 text-xs font-medium mb-0.5">Current Page</p>
              <p className="text-slate-800 text-2xl font-bold">{currentPage} / {totalPages}</p>
            </div>
            <div className="bg-slate-100 p-3 rounded-lg">
              <FaFileCode size={22} className="text-slate-600" />
            </div>
          </div>
        </CardBody>
      </Card>

      <Card className="bg-white shadow-sm border border-slate-200 hover:shadow-md transition-all">
        <CardBody className="p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-slate-500 text-xs font-medium mb-0.5">Items Showing</p>
              <p className="text-slate-800 text-2xl font-bold">{itemsShowing}</p>
            </div>
            <div className="bg-slate-100 p-3 rounded-lg">
              <FaChartLine size={22} className="text-slate-600" />
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}