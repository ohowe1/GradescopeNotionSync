// Saves options to chrome.storage
const saveOptions = () => {
  const notionApiKey = document.getElementById('notionApiKey').value;
  const notionAssignmentsDataSourceId = document.getElementById('notionAssignmentsDataSourceId').value;
  const notionClassesDataSourceId = document.getElementById('notionClassesDataSourceId').value;

  chrome.storage.sync.set(
    { notionApiKey: notionApiKey, notionAssignmentsDataSourceId: notionAssignmentsDataSourceId, notionClassesDataSourceId: notionClassesDataSourceId },
    () => {
      // Update status to let user know options were saved.
      const status = document.getElementById('status');
      status.textContent = 'Options saved.';
      setTimeout(() => {
        status.textContent = '';
      }, 750);
    }
  );
};

// Restores select box and checkbox state using the preferences
// stored in chrome.storage.
const restoreOptions = () => {
  chrome.storage.sync.get(
    { notionApiKey: '', notionAssignmentsDataSourceId: '', notionClassesDataSourceId: '' },
    (items) => {
      document.getElementById('notionApiKey').value = items.notionApiKey;
      document.getElementById('notionAssignmentsDataSourceId').value = items.notionAssignmentsDataSourceId;
      document.getElementById('notionClassesDataSourceId').value = items.notionClassesDataSourceId;
    }
  );
};

const clearCache = () => {
  chrome.storage.sync.remove('notionClassIdCache', () => {
    const status = document.getElementById('status');
    status.textContent = 'Class ID cache cleared.';
    setTimeout(() => {
      status.textContent = '';
    }, 750);
  });
}

document.addEventListener('DOMContentLoaded', restoreOptions);
document.getElementById('save').addEventListener('click', saveOptions);
document.getElementById('clearCache').addEventListener('click', clearCache);