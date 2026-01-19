function getAssignmentElements() {
  const assignmentTableWrapper = document.getElementById(
    "assignments-student-table_wrapper",
  );

  if (!assignmentTableWrapper) {
    console.error("Assignment table wrapper not found");
    return [];
  }

  const assignmentRows = assignmentTableWrapper.querySelectorAll("tbody tr");
  return Array.from(assignmentRows);
}

function getAssignmentDataFromElement(assignmentElement) {
  const titleElement = assignmentElement.querySelector("th:nth-child(1)");
  const statusElement = assignmentElement.querySelector("td:nth-child(2)");
  const dueDateElement = assignmentElement.querySelector("td:nth-child(3)");

  if (!titleElement || !dueDateElement || !statusElement) {
    console.error(
      "One or more assignment data elements not found",
      assignmentElement,
    );
    return null;
  }

  const dueDateTimeElement = dueDateElement.querySelector(
    ".submissionTimeChart--dueDate",
  );
  if (!dueDateTimeElement) {
    console.error("Due date time element not found", dueDateElement);
    return null;
  }

  const title = titleElement.innerText.trim();
  const dueDate = dueDateTimeElement.getAttribute("datetime");
  const status = statusElement.innerText.trim();

  const linkElement = titleElement.querySelector("a");
  let assignmentId = null;
  if (linkElement) {
    assignmentId = linkElement.href.match(/assignments\/(\d+)/)[1];
  }

  return {
    title,
    dueDate,
    status,
    assignmentId,
    assignmentElement,
  };
}

function getClassIdFromUrl() {
  const classIdMatch = window.location.href.match(/courses\/(\d+)/)[1];

  if (!classIdMatch) {
    return null;
  }

  return classIdMatch;
}

function checkConsistentData(gradescopeAssignment, notionAssignment) {
  if (
    gradescopeAssignment.title !==
    notionAssignment.properties.Name.title[0]?.text.content
  ) {
    return false;
  }

  const notionDueDate = notionAssignment.properties["Due Date"].date?.start;
  if (
    new Date(gradescopeAssignment.dueDate).getTime() !==
    new Date(notionDueDate).getTime()
  ) {
    return false;
  }

  return true;
}

async function run() {
  const classId = getClassIdFromUrl();
  if (!classId) {
    console.error("Class ID not found in URL");
    return;
  }

  const assignmentElements = getAssignmentElements();
  const assignments = assignmentElements
    .map(getAssignmentDataFromElement)
    .filter((a) => a !== null);

  const resp =
    await chrome.runtime.sendMessage({
      action: "fetchNotionData",
      gradescopeClassId: classId,
    });

  if (!resp.data) {
    alert(resp.error ?? "Failed to fetch Notion data")
    console.error(resp)
    return;
  }
  
  const { notionClassId, notionAssignmentData } = resp.data;

  for (const assignment of assignments) {
    const matchingNotionAssignment = notionAssignmentData.find(
      (n) =>
        n.properties["Gradescope Assignment ID"].rich_text[0]?.text.content ===
        assignment.assignmentId,
    );

    const titleElement =
      assignment.assignmentElement.querySelector("th:nth-child(1)");

    const button = document.createElement("button");
    button.style.marginLeft = "8px";
    button.style.textDecoration = "none";
    button.style.padding = "2px 6px";
    button.style.fontSize = "12px";
    button.style.cursor = "pointer";
    button.style.borderRadius = "4px";
    button.style.border = "none";
    button.style.color = "white";

    titleElement.appendChild(button);

    const state = matchingNotionAssignment
      ? checkConsistentData(assignment, matchingNotionAssignment)
        ? "up-to-date"
        : "needs-update"
      : "not-in-notion";

    if (state === "needs-update") {
      button.innerText = "U";
      button.style.backgroundColor = "orange";
      button.onclick = async () => {
        const resp = await chrome.runtime.sendMessage({
          action: "updateNotionAssignment",
          pageId: matchingNotionAssignment.id,
          assignmentData: {
            title: assignment.title,
            assignmentId: assignment.assignmentId,
            dueDate: assignment.dueDate,
            classNotionPageId: notionClassId,
          },
        });

        if (!resp.data) {
          alert(resp.error ?? "Failed to add to Notion");
          console.error(resp);
          return;
        }

        // Update UI to reflect up-to-date state
        button.innerText = "G";
        button.style.backgroundColor = "green";
        button.style.cursor = "default";
        button.onclick = null;
      };
    } else if (state === "not-in-notion") {
      button.innerText = "A";
      button.style.backgroundColor = "blue";
      button.onclick = async () => {
        console.log("Add", assignment.title);

        const resp = await chrome.runtime.sendMessage({
          action: "createNotionAssignment",
          assignmentData: {
            title: assignment.title,
            assignmentId: assignment.assignmentId,
            dueDate: assignment.dueDate,
            classNotionPageId: notionClassId,
          },
        });
        
        if (!resp.data) {
          alert(resp.error ?? "Failed to add to Notion");
          console.error(resp);
          return;
        }

        // Update UI to reflect up-to-date state
        button.innerText = "G";
        button.style.backgroundColor = "green";
        button.style.cursor = "default";
        button.onclick = null;
      };
    } else {
      button.innerText = "G";
      button.style.backgroundColor = "green";
      button.style.cursor = "default";
      button.onclick = null;
    }
  }
}

function addFetchButton() {
  const parent = document.querySelector("div.courseHeader--courseID");

  if (!parent) {
    console.error("Course header not found");
    return;
  }

  const fetchButton = document.createElement("button");
  fetchButton.innerText = "Sync with Notion";
  fetchButton.style.marginLeft = "16px";
  fetchButton.style.padding = "3px 3px";
  fetchButton.style.borderRadius = "4px";
  fetchButton.style.background = "#0957D0";
  fetchButton.style.color = "white";

  fetchButton.onclick = () => {
    run();
  };

  parent.appendChild(fetchButton);
}

addFetchButton();
