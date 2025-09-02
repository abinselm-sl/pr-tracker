import React from 'react';
import { PurchaseRequisition } from '../types';
import { PrinterIcon, XMarkIcon, InboxStackIcon, ArchiveBoxIcon, DocumentArrowDownIcon } from './icons';

// Make SheetJS library available from window
declare const XLSX: any;

interface ReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  inProgressPrs: PurchaseRequisition[];
  completedPrs: PurchaseRequisition[];
}

const ReportModal: React.FC<ReportModalProps> = ({ isOpen, onClose, inProgressPrs, completedPrs }) => {
  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };
  
  const handleExportToExcel = () => {
    const workbook = XLSX.utils.book_new();

    const setColumnWidths = (sheet: any, widths: { wch: number }[]) => {
      sheet['!cols'] = widths;
    };

    // 1. Prepare data for "In Progress" sheet
    if (inProgressPrs.length > 0) {
      const inProgressData = inProgressPrs.flatMap(pr => {
        const pendingItems = pr.items.filter(item => !item.isComplete);
        return pendingItems.map(item => ({
            'PR Name': pr.name,
            'Item Description': item.description,
            'Original Qty': item.originalQuantity,
            'Received Qty': item.receivedQuantity,
            'Pending Qty': item.originalQuantity - item.receivedQuantity,
            'Comment': item.comment,
        }));
      });

      const inProgressSheet = XLSX.utils.json_to_sheet(inProgressData);
      setColumnWidths(inProgressSheet, [
        { wch: 40 }, // PR Name
        { wch: 50 }, // Item Description
        { wch: 15 }, // Original Qty
        { wch: 15 }, // Received Qty
        { wch: 15 }, // Pending Qty
        { wch: 40 }, // Comment
      ]);
      XLSX.utils.book_append_sheet(workbook, inProgressSheet, 'In Progress');
    }

    // 2. Prepare data for "Completed" sheet
    if (completedPrs.length > 0) {
        const completedData = completedPrs.map(pr => ({
            'PR Name': pr.name,
            'Issue Date': pr.issueDate,
        }));
        const completedSheet = XLSX.utils.json_to_sheet(completedData);

        setColumnWidths(completedSheet, [
            { wch: 40 }, // PR Name
            { wch: 15 }, // Issue Date
        ]);

        XLSX.utils.book_append_sheet(workbook, completedSheet, 'Completed PRs');
    }

    // 3. Generate and download the file
    const today = new Date().toISOString().slice(0, 10);
    XLSX.writeFile(workbook, `PR_Status_Report_${today}.xlsx`);
  };

  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });

  return (
    <div className="fixed inset-0 bg-black bg-opacity-60 z-50 flex justify-center items-center p-4" aria-modal="true" role="dialog">
      <div className="bg-white rounded-lg shadow-2xl max-w-4xl w-full h-full max-h-[90vh] flex flex-col">
        {/* Modal Header */}
        <div className="flex justify-between items-center p-4 border-b no-print">
          <h2 className="text-xl font-bold text-gray-900">PR Status Report</h2>
          <div className="flex items-center space-x-4">
             <button
              onClick={handleExportToExcel}
              className="flex items-center bg-green-600 hover:bg-green-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow hover:shadow-lg"
             >
                <DocumentArrowDownIcon className="w-5 h-5 mr-2" />
                Export to Excel
             </button>
             <button
              onClick={handlePrint}
              className="flex items-center bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow hover:shadow-lg"
            >
              <PrinterIcon className="w-5 h-5 mr-2" />
              Print
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 transition-colors"
              aria-label="Close modal"
            >
              <XMarkIcon className="w-7 h-7" />
            </button>
          </div>
        </div>
        
        {/* Report Content */}
        <div id="report-content" className="overflow-y-auto p-6">
            <div className="mb-8">
                <h1 className="text-3xl font-bold text-gray-800">Purchase Requisition Status Report</h1>
                <p className="text-gray-500">Generated on: {today}</p>
            </div>

            {/* In Progress Section */}
            <div className="mb-8">
                <div className="flex items-center mb-4">
                    <InboxStackIcon className="w-6 h-6 mr-3 text-blue-600" />
                    <h2 className="text-2xl font-semibold text-gray-800">In Progress Requisitions</h2>
                </div>
                {inProgressPrs.length > 0 ? (
                    inProgressPrs.map(pr => {
                        const pendingItems = pr.items.filter(item => !item.isComplete);
                        if (pendingItems.length === 0) return null; // Should not happen if status is In Progress, but good practice
                        return (
                            <div key={pr.id} className="mb-6 p-4 border rounded-lg bg-gray-50">
                                <h3 className="font-bold text-lg text-gray-700">{pr.name}</h3>
                                <p className="text-sm text-gray-500 mb-2">Issued: {pr.issueDate}</p>
                                <ul className="list-disc list-inside space-y-1 pl-2 text-sm">
                                    {pendingItems.map(item => (
                                        <li key={item.id} className="text-gray-600">
                                            <span className="font-medium">{item.description}</span>
                                            - <span className="text-red-600">Pending: {item.originalQuantity - item.receivedQuantity} of {item.originalQuantity}</span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })
                ) : (
                    <p className="text-gray-500 italic">No purchase requisitions are currently in progress.</p>
                )}
            </div>

            {/* Completed Section */}
            <div>
                 <div className="flex items-center mb-4">
                    <ArchiveBoxIcon className="w-6 h-6 mr-3 text-green-600" />
                    <h2 className="text-2xl font-semibold text-gray-800">Completed Requisitions</h2>
                </div>
                {completedPrs.length > 0 ? (
                     <div className="p-4 border rounded-lg bg-gray-50">
                        <ul className="list-disc list-inside space-y-2 text-sm">
                            {completedPrs.map(pr => (
                                <li key={pr.id} className="text-gray-700 font-medium">{pr.name}</li>
                            ))}
                        </ul>
                    </div>
                ) : (
                    <p className="text-gray-500 italic">No purchase requisitions have been completed yet.</p>
                )}
            </div>
        </div>
      </div>
    </div>
  );
};

export default ReportModal;