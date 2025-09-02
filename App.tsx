import React, { useState, useRef, useMemo } from 'react';
import useLocalStorage from './hooks/useLocalStorage';
import { PurchaseRequisition, PRItem, PRStatus, LastModifiedInfo } from './types';
import PRDetails from './components/PRDetails';
import { UploadIcon, PrinterIcon, SearchIcon, XMarkIcon } from './components/icons';
import Sidebar from './components/Sidebar';
import ConfirmationModal from './components/ConfirmationModal';
import ReportModal from './components/ReportModal';
import SearchResults from './components/SearchResults';
import { useUserSession } from './hooks/useUserSession';
import LoginModal from './components/LoginModal';
import ActiveUsers from './components/ActiveUsers';

// Define initial value outside the component to ensure a stable reference for useLocalStorage.
const initialPRs: PurchaseRequisition[] = [];

// Make SheetJS library available from window
declare const XLSX: any;

function App() {
  const [currentUser, activeSessions, login] = useUserSession();
  const [purchaseRequisitions, setPurchaseRequisitions] = useLocalStorage<PurchaseRequisition[]>('purchaseRequisitions', initialPRs);
  const [selectedPrId, setSelectedPrId] = useState<string | null>(null);
  const [prToDelete, setPrToDelete] = useState<PurchaseRequisition | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [isMultiDeleteModalOpen, setIsMultiDeleteModalOpen] = useState(false);
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [globalItemSearchQuery, setGlobalItemSearchQuery] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (!files || files.length === 0) return;

    const processFile = (file: File): Promise<PurchaseRequisition | { file: File, error: string }> => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (e) => {
                try {
                    const data = new Uint8Array(e.target?.result as ArrayBuffer);
                    const workbook = XLSX.read(data, { type: 'array', cellDates: true });
                    const sheetName = workbook.SheetNames[0];
                    const worksheet = workbook.Sheets[sheetName];
                    const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1 }) as any[][];
                    
                    // Extract issue date from H3
                    let issueDate = new Date();
                    const dateCell = worksheet['H3'];
                    if (dateCell && dateCell.v instanceof Date) {
                        issueDate = dateCell.v;
                    }
                    
                    // Extract Requisition By and Approved By
                    let requisitionBy = 'N/A';
                    let approvedBy = 'N/A';

                    const findValueInRow = (row: any[], label: string): string | null => {
                        const labelIndex = row.findIndex(cell => typeof cell === 'string' && cell.toLowerCase().trim().includes(label));
                        if (labelIndex !== -1) {
                            // Search for the next non-empty cell in the same row
                            for (let i = labelIndex + 1; i < row.length; i++) {
                                const value = String(row[i] || '').trim();
                                if (value) {
                                    return value;
                                }
                            }
                        }
                        return null;
                    };
                    
                    // Search in the first 20 rows for efficiency
                    const searchArea = rows.slice(0, 20);
                    for (const row of searchArea) {
                        if (!Array.isArray(row)) continue;
                        
                        if (requisitionBy === 'N/A') {
                            const foundReq = findValueInRow(row, 'requisition by');
                            if (foundReq) requisitionBy = foundReq;
                        }

                        if (approvedBy === 'N/A') {
                            const foundApp = findValueInRow(row, 'approved by');
                            if (foundApp) approvedBy = foundApp;
                        }

                        // Stop searching if both are found
                        if (requisitionBy !== 'N/A' && approvedBy !== 'N/A') {
                            break;
                        }
                    }

                    let headerRowIndex = -1;
                    let descColIndex = -1;
                    let qtyColIndex = -1;

                    for (let i = 0; i < rows.length; i++) {
                        const row = rows[i];
                        if (!Array.isArray(row)) continue;
                        const dIndex = row.findIndex(cell => typeof cell === 'string' && cell.toLowerCase().includes('description'));
                        const qIndex = row.findIndex(cell => typeof cell === 'string' && cell.toLowerCase().trim() === 'qty');
                        if (dIndex !== -1 && qIndex !== -1) {
                            headerRowIndex = i;
                            descColIndex = dIndex;
                            qtyColIndex = qIndex;
                            break;
                        }
                    }
                    
                    if (headerRowIndex === -1) {
                        resolve({ file, error: 'Could not find a header row with "Description" and "Qty".' });
                        return;
                    }
                    
                    const itemsData = rows.slice(headerRowIndex + 1).filter(row => {
                        if (!Array.isArray(row) || row.length <= Math.max(descColIndex, qtyColIndex)) return false;
                        const desc = row[descColIndex];
                        const qty = row[qtyColIndex];
                        const hasDesc = desc !== null && desc !== undefined && String(desc).trim() !== '';
                        const numQty = Number(qty);
                        const hasValidQty = !isNaN(numQty) && isFinite(numQty);
                        return hasDesc && hasValidQty;
                    });

                    if (itemsData.length === 0) {
                        resolve({ file, error: 'No valid item rows found after the header.' });
                        return;
                    }

                    const newPRItems: PRItem[] = itemsData.map((row, index) => ({
                      id: `${Date.now()}-${file.name}-${index}`,
                      description: String(row[descColIndex] || 'No Description'),
                      originalQuantity: Number(row[qtyColIndex]) || 0,
                      receivedQuantity: 0,
                      comment: '',
                      isComplete: false,
                    }));
                    
                    const newPR: PurchaseRequisition = {
                      id: `${Date.now()}-${file.name}`,
                      name: file.name.replace(/\.(xlsx|xls|csv)$/, ''),
                      issueDate: issueDate.toLocaleDateString(),
                      status: PRStatus.InProgress,
                      items: newPRItems,
                      requisitionBy,
                      approvedBy,
                      lastModifiedBy: {
                        userName: currentUser!.userName,
                        timestamp: Date.now(),
                      },
                    };

                    resolve(newPR);
                } catch (error) {
                    console.error("Error parsing Excel file:", error);
                    resolve({ file, error: "Failed to parse. Please ensure it's a valid format." });
                }
            };
            reader.onerror = () => {
                resolve({ file, error: "Failed to read the file." });
            };
            reader.readAsArrayBuffer(file);
        });
    };

    const filePromises = Array.from(files).map(processFile);

    Promise.all(filePromises).then(results => {
        const newPRs: PurchaseRequisition[] = [];
        const failedFiles: { file: File, error: string }[] = [];

        results.forEach(res => {
            if ('id' in res) {
                newPRs.push(res);
            } else {
                failedFiles.push(res);
            }
        });

        if (newPRs.length > 0) {
            setPurchaseRequisitions(prev => [...newPRs, ...prev]);
            setSelectedPrId(newPRs[0].id);
        }

        if (failedFiles.length > 0) {
            const errorMessages = failedFiles.map(f => `- ${f.file.name}: ${f.error}`).join('\n');
            alert(`Successfully imported ${newPRs.length} PR(s).\n\nFailed to import ${failedFiles.length} file(s):\n${errorMessages}`);
        }
    });

    if (fileInputRef.current) {
        fileInputRef.current.value = '';
    }
  };
  
  const handleUpdateItem = (prId: string, itemId: string, updatedFields: Partial<PRItem>) => {
    setPurchaseRequisitions(prevPRs => {
      const newPRs = prevPRs.map(pr => {
        if (pr.id === prId) {
          const lastModifiedInfo: LastModifiedInfo = {
            userName: currentUser!.userName,
            timestamp: Date.now(),
          };

          const updatedItems = pr.items.map(item => {
            if (item.id === itemId) {
              const wasComplete = item.isComplete;
              const isNowComplete = updatedFields.isComplete === true;
              const finalUpdatedFields = { ...updatedFields };

              if (isNowComplete && !wasComplete) {
                const today = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
                const dateComment = `Received on ${today}.`;
                finalUpdatedFields.comment = [dateComment, item.comment].filter(Boolean).join(' ');
              }

              return { ...item, ...finalUpdatedFields, lastModifiedBy: lastModifiedInfo };
            }
            return item;
          });

          const allItemsComplete = updatedItems.every(item => item.isComplete);
          const newStatus = allItemsComplete ? PRStatus.Completed : PRStatus.InProgress;

          // If the PR is now complete, deselect it if it was selected
          if (newStatus === PRStatus.Completed && selectedPrId === prId) {
            setSelectedPrId(null);
          }

          return { ...pr, items: updatedItems, status: newStatus, lastModifiedBy: lastModifiedInfo };
        }
        return pr;
      });
      return newPRs;
    });
  };

  const handleUpdateAllItems = (prId: string, complete: boolean) => {
    setPurchaseRequisitions(prevPRs => {
      return prevPRs.map(pr => {
        if (pr.id === prId) {
          const lastModifiedInfo: LastModifiedInfo = {
            userName: currentUser!.userName,
            timestamp: Date.now(),
          };

          const updatedItems = pr.items.map(item => {
            const wasComplete = item.isComplete;
            const isBecomingComplete = complete && !wasComplete;
            
            const updates: Partial<PRItem> = { isComplete: complete };
            if (complete) {
              updates.receivedQuantity = item.originalQuantity;
            }

            if (isBecomingComplete) {
              const today = new Date().toLocaleDateString('en-CA');
              const dateComment = `Received on ${today}.`;
              updates.comment = [dateComment, item.comment].filter(Boolean).join(' ');
            }
            
            return { ...item, ...updates, lastModifiedBy: lastModifiedInfo };
          });

          const allItemsComplete = updatedItems.every(item => item.isComplete);
          const newStatus = allItemsComplete ? PRStatus.Completed : PRStatus.InProgress;

          if (newStatus === PRStatus.Completed && selectedPrId === prId) {
            setSelectedPrId(null);
          }

          return { ...pr, items: updatedItems, status: newStatus, lastModifiedBy: lastModifiedInfo };
        }
        return pr;
      });
    });
  };

  const handleDeletePr = (prId: string) => {
    setPurchaseRequisitions(prev => prev.filter(pr => pr.id !== prId));
    if (selectedPrId === prId) {
      setSelectedPrId(null);
    }
    setPrToDelete(null); 
  };
  
  const handleSelectionToggle = (prId: string) => {
    setSelection(prev => {
      const newSelection = new Set(prev);
      if (newSelection.has(prId)) {
        newSelection.delete(prId);
      } else {
        newSelection.add(prId);
      }
      return newSelection;
    });
  };
  
  const requestDeleteSelection = () => {
    if (selection.size > 0) {
      setIsMultiDeleteModalOpen(true);
    }
  };

  const confirmDeleteSelection = () => {
    setPurchaseRequisitions(prev => prev.filter(pr => !selection.has(pr.id)));
    if (selectedPrId && selection.has(selectedPrId)) {
      setSelectedPrId(null);
    }
    setSelection(new Set());
    setIsMultiDeleteModalOpen(false);
  };


  const requestDeletePr = (prId: string) => {
    const pr = purchaseRequisitions.find(p => p.id === prId);
    if (pr) {
      setPrToDelete(pr);
    }
  };

  const { inProgressPrs, completedPrs } = useMemo(() => {
    const inProgress = purchaseRequisitions.filter(pr => pr.status === PRStatus.InProgress);
    const completed = purchaseRequisitions.filter(pr => pr.status === PRStatus.Completed);
    return { inProgressPrs: inProgress, completedPrs: completed };
  }, [purchaseRequisitions]);

  const selectedPR = useMemo(() => {
    return purchaseRequisitions.find(pr => pr.id === selectedPrId) || null;
  }, [purchaseRequisitions, selectedPrId]);

  const searchResultItems = useMemo(() => {
    if (!globalItemSearchQuery.trim()) {
      return [];
    }
    const results: { item: PRItem; prName: string; prId: string }[] = [];
    purchaseRequisitions.forEach(pr => {
      pr.items.forEach(item => {
        if (item.description.toLowerCase().includes(globalItemSearchQuery.toLowerCase())) {
          results.push({
            item,
            prName: pr.name,
            prId: pr.id,
          });
        }
      });
    });
    return results;
  }, [purchaseRequisitions, globalItemSearchQuery]);

  const handleSelectPrFromSearch = (prId: string) => {
    setSelectedPrId(prId);
    setGlobalItemSearchQuery('');
  };

  if (!currentUser) {
    return <LoginModal onLogin={login} />;
  }

  return (
    <div className="h-screen w-screen flex flex-col font-sans bg-gray-100">
      {prToDelete && (
        <ConfirmationModal
            isOpen={!!prToDelete}
            onClose={() => setPrToDelete(null)}
            onConfirm={() => handleDeletePr(prToDelete.id)}
            title="Delete Purchase Requisition?"
            message={`Are you sure you want to permanently delete "${prToDelete.name}"? This action cannot be undone.`}
        />
      )}
      {isMultiDeleteModalOpen && (
        <ConfirmationModal
            isOpen={isMultiDeleteModalOpen}
            onClose={() => setIsMultiDeleteModalOpen(false)}
            onConfirm={confirmDeleteSelection}
            title={`Delete ${selection.size} Requisitions?`}
            message={`Are you sure you want to permanently delete ${selection.size} selected item(s)? This action cannot be undone.`}
        />
      )}
      <ReportModal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        inProgressPrs={inProgressPrs}
        completedPrs={completedPrs}
      />
      <header className="bg-white shadow-md z-10 flex-shrink-0">
        <div className="container mx-auto px-6 py-3 flex justify-between items-center">
          <h1 className="text-2xl font-bold text-gray-800 flex-shrink-0">Logistics PR Tracker</h1>
          <div className="relative flex-grow max-w-xl mx-4">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3">
              <SearchIcon className="w-5 h-5 text-gray-400" />
            </span>
            <input
              type="text"
              placeholder="Search all items by description..."
              value={globalItemSearchQuery}
              onChange={(e) => setGlobalItemSearchQuery(e.target.value)}
              className="w-full pl-10 pr-10 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent sm:text-sm"
              aria-label="Search all items across all purchase requisitions"
            />
            {globalItemSearchQuery && (
              <button
                onClick={() => setGlobalItemSearchQuery('')}
                className="absolute inset-y-0 right-0 flex items-center pr-3"
                aria-label="Clear search"
              >
                <XMarkIcon className="w-5 h-5 text-gray-500 hover:text-gray-700" />
              </button>
            )}
          </div>
          <div className="flex items-center space-x-4 flex-shrink-0">
             <ActiveUsers currentUser={currentUser} sessions={activeSessions} />
             <button
              onClick={() => setIsReportModalOpen(true)}
              className="flex items-center bg-gray-600 hover:bg-gray-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow hover:shadow-lg"
            >
              <PrinterIcon className="w-5 h-5 mr-2" />
              Generate Report
            </button>
            <button
              onClick={handleUploadClick}
              className="flex items-center bg-blue-600 hover:bg-blue-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow hover:shadow-lg"
            >
              <UploadIcon className="w-5 h-5 mr-2" />
              Upload New PR
            </button>
          </div>
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            className="hidden"
            accept=".xlsx, .xls"
            multiple
          />
        </div>
      </header>
      <main className="flex-1 flex overflow-hidden">
        <Sidebar 
          inProgressPrs={inProgressPrs}
          completedPrs={completedPrs}
          selectedPrId={selectedPrId}
          onSelectPr={setSelectedPrId}
          selection={selection}
          onSelectionToggle={handleSelectionToggle}
          onRequestDeleteSelection={requestDeleteSelection}
        />
        <div className="flex-1 bg-slate-100 overflow-y-auto">
          {globalItemSearchQuery ? (
            <SearchResults
              results={searchResultItems}
              onSelectPr={handleSelectPrFromSearch}
            />
          ) : (
            <PRDetails 
              pr={selectedPR} 
              onUpdateItem={handleUpdateItem} 
              onUpdateAllItems={handleUpdateAllItems}
              onDeleteRequest={requestDeletePr}
            />
          )}
        </div>
      </main>
    </div>
  );
}

export default App;