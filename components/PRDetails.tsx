import React, { useRef, useEffect, useState, useMemo } from 'react';
import { PurchaseRequisition, PRItem } from '../types';
import { DocumentTextIcon, CheckCircleIcon, ExclamationTriangleIcon, TrashIcon, SearchIcon } from './icons';

// Helper function for relative time formatting
const formatRelativeTime = (timestamp: number): string => {
    const now = new Date();
    const then = new Date(timestamp);
    const diffInSeconds = Math.floor((now.getTime() - then.getTime()) / 1000);

    if (diffInSeconds < 60) return 'just now';
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)} minute${Math.floor(diffInSeconds / 60) > 1 ? 's' : ''} ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)} hour${Math.floor(diffInSeconds / 3600) > 1 ? 's' : ''} ago`;
    if (diffInSeconds < 2592000) return `${Math.floor(diffInSeconds / 86400)} day${Math.floor(diffInSeconds / 86400) > 1 ? 's' : ''} ago`;

    return then.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

interface PRDetailsProps {
  pr: PurchaseRequisition | null;
  onUpdateItem: (prId: string, itemId: string, updatedItem: Partial<PRItem>) => void;
  onUpdateAllItems: (prId: string, complete: boolean) => void;
  onDeleteRequest: (prId: string) => void;
}

const PRDetails: React.FC<PRDetailsProps> = ({ pr, onUpdateItem, onUpdateAllItems, onDeleteRequest }) => {
  const headerCheckboxRef = useRef<HTMLInputElement>(null);
  const [searchQuery, setSearchQuery] = useState('');

  // All hooks must be called at the top level, unconditionally.
  useEffect(() => {
    if (headerCheckboxRef.current) {
      if (pr) {
        const allItemsComplete = pr.items.length > 0 && pr.items.every(item => item.isComplete);
        const someItemsComplete = pr.items.some(item => item.isComplete);
        headerCheckboxRef.current.indeterminate = someItemsComplete && !allItemsComplete;
      } else {
        // Reset when pr is null to avoid stale state from a previous selection
        headerCheckboxRef.current.indeterminate = false;
      }
    }
  }, [pr]); // The effect correctly depends only on `pr`.
  
  useEffect(() => {
    // Clear search when PR changes
    setSearchQuery('');
  }, [pr?.id]);

  const filteredItems = useMemo(() => {
    if (!pr) return [];
    if (!searchQuery.trim()) {
      return pr.items;
    }
    return pr.items.filter(item =>
      item.description.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [pr, searchQuery]);


  if (!pr) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-500">
        <DocumentTextIcon className="w-24 h-24 text-gray-300 mb-4" />
        <h2 className="text-2xl font-semibold">Select a Purchase Requisition</h2>
        <p>Choose a PR from the left panel to view its items.</p>
      </div>
    );
  }

  // From this point on, `pr` is guaranteed to be non-null.
  // IMPORTANT: The "select all" logic must operate on ALL items, not just filtered ones.
  const allItemsComplete = pr.items.length > 0 && pr.items.every(item => item.isComplete);
  
  const handleSelectAll = () => {
      const newCompleteState = !allItemsComplete;
      onUpdateAllItems(pr.id, newCompleteState);
  };

  const handleQuantityChange = (itemId: string, value: string) => {
    const receivedQuantity = parseInt(value, 10) || 0;
    const originalItem = pr.items.find(item => item.id === itemId);
    if (originalItem) {
        const isComplete = receivedQuantity >= originalItem.originalQuantity;
        onUpdateItem(pr.id, itemId, { receivedQuantity, isComplete });
    }
  };

  const handleCheckboxChange = (itemId: string, checked: boolean) => {
    const originalItem = pr.items.find(item => item.id === itemId);
    if (originalItem) {
      const updates: Partial<PRItem> = { isComplete: checked };
      if (checked) {
          updates.receivedQuantity = originalItem.originalQuantity;
      }
      onUpdateItem(pr.id, itemId, updates);
    }
  };


  return (
    <div className="p-6">
      <div className="flex justify-between items-start mb-6">
          <div>
            <h2 className="text-3xl font-bold text-gray-800 mb-2">{pr.name}</h2>
            <div className="space-y-1 text-sm text-gray-500">
                <p>Issued on: {pr.issueDate}</p>
                <p>Requisition by: <span className="font-medium text-gray-600">{pr.requisitionBy}</span></p>
                <p>Approved by: <span className="font-medium text-gray-600">{pr.approvedBy}</span></p>
                {pr.lastModifiedBy && (
                    <p className="text-xs text-gray-400 italic pt-1">
                        Last updated {formatRelativeTime(pr.lastModifiedBy.timestamp)} by {pr.lastModifiedBy.userName}
                    </p>
                )}
            </div>
          </div>
          <button
            onClick={() => onDeleteRequest(pr.id)}
            className="flex items-center bg-red-600 hover:bg-red-700 text-white font-bold py-2 px-4 rounded-lg transition-colors shadow hover:shadow-lg flex-shrink-0"
            aria-label={`Delete purchase requisition ${pr.name}`}
          >
            <TrashIcon className="w-5 h-5 mr-2" />
            Delete PR
          </button>
        </div>
      
      <div className="relative mb-4">
        <span className="absolute inset-y-0 left-0 flex items-center pl-3">
          <SearchIcon className="w-5 h-5 text-gray-400" />
        </span>
        <input
          type="text"
          placeholder="Search items by description..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent sm:text-sm"
          aria-label="Search items in this purchase requisition"
        />
      </div>

      <div className="overflow-x-auto bg-white rounded-lg shadow">
        <table className="min-w-full divide-y divide-gray-200">
          <thead className="bg-gray-50">
            <tr>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/12">
                <input
                    ref={headerCheckboxRef}
                    type="checkbox"
                    checked={allItemsComplete}
                    onChange={handleSelectAll}
                    className="h-5 w-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                    aria-label="Select all items"
                    title={allItemsComplete ? 'Deselect all items' : 'Select all items'}
                  />
              </th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-4/12">Item Description</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-1/12">Original Qty</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-2/12">Received Qty</th>
              <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider w-4/12">Comment</th>
            </tr>
          </thead>
          <tbody className="bg-white divide-y divide-gray-200">
            {filteredItems.length > 0 ? (
                filteredItems.map((item) => {
                const isPartial = !item.isComplete && item.receivedQuantity > 0;
                return (
                <tr 
                    key={item.id} 
                    className={`transition-colors ${
                        item.isComplete 
                            ? 'bg-green-50 text-gray-500' 
                            : isPartial 
                                ? 'bg-yellow-50 text-gray-900' 
                                : 'text-gray-900'
                        }`}
                    title={item.lastModifiedBy ? `Last updated by ${item.lastModifiedBy.userName} on ${new Date(item.lastModifiedBy.timestamp).toLocaleString()}` : ''}
                >
                    <td className="px-6 py-4 whitespace-nowrap">
                    <input
                        type="checkbox"
                        checked={item.isComplete}
                        onChange={(e) => handleCheckboxChange(item.id, e.target.checked)}
                        className="h-5 w-5 text-blue-600 border-gray-300 rounded focus:ring-blue-500 cursor-pointer"
                    />
                    </td>
                    <td className="px-6 py-4 whitespace-normal text-sm font-medium">
                    <div className="flex items-center">
                        {item.isComplete && <CheckCircleIcon className="w-5 h-5 text-green-500 mr-2 flex-shrink-0" title="Item complete"/>}
                        {isPartial && <ExclamationTriangleIcon className="w-5 h-5 text-yellow-500 mr-2 flex-shrink-0" title={`Partially received: ${item.receivedQuantity} of ${item.originalQuantity}`} />}
                        <span className={item.isComplete ? 'line-through' : ''}>
                        {item.description}
                        </span>
                    </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center">{item.originalQuantity}</td>
                    <td className="px-6 py-4 whitespace-nowrap">
                    <input
                        type="number"
                        value={item.receivedQuantity}
                        onChange={(e) => handleQuantityChange(item.id, e.target.value)}
                        min="0"
                        max={item.originalQuantity}
                        disabled={item.isComplete}
                        className={`w-24 shadow-sm focus:ring-blue-500 focus:border-blue-500 block sm:text-sm border-gray-300 rounded-md ${item.isComplete ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    />
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                    <input
                        type="text"
                        value={item.comment}
                        onChange={(e) => onUpdateItem(pr.id, item.id, { comment: e.target.value })}
                        placeholder="Add a comment..."
                        disabled={item.isComplete}
                        className={`w-full shadow-sm focus:ring-blue-500 focus:border-blue-500 block sm:text-sm border-gray-300 rounded-md ${item.isComplete ? 'bg-gray-100 cursor-not-allowed' : ''}`}
                    />
                    </td>
                </tr>
                )
              })
            ) : (
                <tr>
                    <td colSpan={5} className="text-center py-10 text-gray-500 italic">
                        {pr.items.length > 0 ? 'No items match your search.' : 'This PR has no items.'}
                    </td>
                </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PRDetails;
