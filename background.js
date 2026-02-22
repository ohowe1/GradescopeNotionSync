async function fetchNotionClassesData(
  notionApiKey,
  classDatabaseId,
  gradescopeClassId,
) {
  const myHeaders = new Headers();
  myHeaders.append("Notion-Version", "2025-09-03");
  myHeaders.append("Authorization", `Bearer ${notionApiKey}`);
  myHeaders.append("Content-Type", "application/json");

  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: JSON.stringify({
      filter: {
        property: "Gradescope Class ID",
        rich_text: {
          contains: gradescopeClassId,
        },
      },
    }),
  };

  let searchParams = new URLSearchParams();
  searchParams.append("filter_properties", "Gradescope Class ID");

  try {
    const response = await fetch(
      `https://api.notion.com/v1/data_sources/${classDatabaseId}/query?` +
        searchParams.toString(),
      requestOptions,
    );
    const result = await response.json();

    return result;
  } catch (error) {
    console.error(error);

    return null;
  }
}

async function fetchNotionClassId(
  notionApiKey,
  classDatabaseId,
  gradescopeClassId,
) {
  const notionClassIdCache =
    (await chrome.storage.sync.get(["notionClassIdCache"]))
      .notionClassIdCache ?? {};

  if (gradescopeClassId in notionClassIdCache) {
    return notionClassIdCache[gradescopeClassId];
  }

  const classData = await fetchNotionClassesData(
    notionApiKey,
    classDatabaseId,
    gradescopeClassId,
  );
  if (!classData || !classData.results || classData.results.length === 0) {
    console.error("No matching class found in Notion");
    return null;
  }

  notionClassIdCache[gradescopeClassId] = classData.results[0].id;
  await chrome.storage.sync.set({
    notionClassIdCache: notionClassIdCache,
  });

  return classData.results[0].id;
}

async function fetchNotionAssignmentsData(
  notionApiKey,
  assignmentDatabaseId,
  notionClassId,
) {
  const myHeaders = new Headers();
  myHeaders.append("Notion-Version", "2025-09-03");
  myHeaders.append("Authorization", `Bearer ${notionApiKey}`);
  myHeaders.append("Content-Type", "application/json");

  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: JSON.stringify({
      filter: {
        property: "Class",
        relation: {
          contains: notionClassId,
        },
      },
    }),
  };

  let searchParams = new URLSearchParams();
  searchParams.append("filter_properties", "Due Date");
  searchParams.append("filter_properties", "Name");
  searchParams.append("filter_properties", "Gradescope Assignment ID");
  searchParams.append("filter_properties", "Points Possible");
  searchParams.append("filter_properties", "Points Earned");

  try {
    const response = await fetch(
      `https://api.notion.com/v1/data_sources/${assignmentDatabaseId}/query?` +
        searchParams.toString(),
      requestOptions,
    );
    const result = await response.json();

    return result;
  } catch (error) {
    console.error(error);

    return null;
  }
}

function constructNotionAssignmentProperties(assignmentData) {
  const properties = {};

  if (assignmentData.title !== undefined) {
    properties.Name = {
      title: [
        {
          text: {
            content: assignmentData.title,
          },
        },
      ],
    };
  }

  if (assignmentData.dueDate !== undefined) {
    properties["Due Date"] = {
      type: "date",
      date: {
        start: new Date(assignmentData.dueDate).toISOString(),
      },
    };
  }

  if (assignmentData.pointsPossible !== undefined) {
    properties["Points Possible"] = {
      number: assignmentData.pointsPossible,
    };
  }

  if (assignmentData.pointsEarned !== undefined) {
    properties["Points Earned"] = {
      number: assignmentData.pointsEarned,
    };
  }

  return properties;
}

async function createNotionAssignment(
  notionApiKey,
  databaseId,
  assignmentData,
) {
  const myHeaders = new Headers();
  myHeaders.append("Notion-Version", "2025-09-03");
  myHeaders.append("Authorization", `Bearer ${notionApiKey}`);
  myHeaders.append("Content-Type", "application/json");

  const requestBody = {
    parent: {
      type: "data_source_id",
      data_source_id: databaseId,
    },
    properties: {
      ...constructNotionAssignmentProperties(assignmentData),
      Class: {
        relation: [
          {
            id: assignmentData.classNotionPageId,
          },
        ],
      },
      "Gradescope Assignment ID": {
        rich_text: [
          {
            text: {
              content: assignmentData.assignmentId,
            },
          },
        ],
      },
      Status: {
        status: {
          name: "Not Started",
        },
      },
    },
  };

  const requestOptions = {
    method: "POST",
    headers: myHeaders,
    body: JSON.stringify(requestBody),
  };

  try {
    const response = await fetch(
      `https://api.notion.com/v1/pages`,
      requestOptions,
    );
    const result = await response.json();
    console.info(result);

    if (result.status === 400) {
      return null;
    }

    return result;
  } catch (error) {
    console.error(error);

    return null;
  }
}

async function updateNotionAssignment(notionApiKey, pageId, assignmentData) {
  const myHeaders = new Headers();
  myHeaders.append("Notion-Version", "2025-09-03");
  myHeaders.append("Authorization", `Bearer ${notionApiKey}`);
  myHeaders.append("Content-Type", "application/json");

  const requestBody = {
    properties: constructNotionAssignmentProperties(assignmentData),
  };

  const requestOptions = {
    method: "PATCH",
    headers: myHeaders,
    body: JSON.stringify(requestBody),
  };

  try {
    const response = await fetch(
      `https://api.notion.com/v1/pages/${pageId}`,
      requestOptions,
    );
    const result = await response.json();
    console.info(result)
    
    if (result.status === 400) {
      return null;
    }

    return result;
  } catch (error) {
    console.error(error);

    return null;
  }
}

async function onMessage(request) {
  if (request.action === "fetchNotionData") {
    const {
      notionApiKey,
      notionAssignmentsDataSourceId,
      notionClassesDataSourceId,
    } = await chrome.storage.sync.get([
      "notionApiKey",
      "notionAssignmentsDataSourceId",
      "notionClassesDataSourceId",
    ]);
    if (
      !notionApiKey ||
      !notionAssignmentsDataSourceId ||
      !notionClassesDataSourceId
    ) {
      return {
        data: null,
        error: "Notion API key or Database ID not set.",
      };
    }

    const classId = await fetchNotionClassId(
      notionApiKey,
      notionClassesDataSourceId,
      request.gradescopeClassId,
    );

    if (!classId) {
      return {
        data: null,
        error: "No matching class found in Notion.",
      };
    }

    const response = await fetchNotionAssignmentsData(
      notionApiKey,
      notionAssignmentsDataSourceId,
      classId,
    );

    console.log("returning data")

    return {
      data: {
        notionAssignmentData: response.results,
        notionClassId: classId,
      },
    };
  } else if (request.action === "createNotionAssignment") {
    const { notionApiKey, notionAssignmentsDataSourceId } =
      await chrome.storage.sync.get([
        "notionApiKey",
        "notionAssignmentsDataSourceId",
      ]);
    if (!notionApiKey || !notionAssignmentsDataSourceId) {
      return {
        data: null,
        error: "Notion API key or Database ID not set.",
      };
    }

    const data = await createNotionAssignment(
      notionApiKey,
      notionAssignmentsDataSourceId,
      request.assignmentData,
    );

    if (data === null) {
      return {
        data: null,
        error: "Failed to create assignment in Notion.",
      };
    }

    return {
      data: data,
    };
  } else if (request.action === "updateNotionAssignment") {
    const { notionApiKey } = await chrome.storage.sync.get(["notionApiKey"]);
    if (!notionApiKey) {
      return {
        data: null,
        error: "Notion API key not set.",
      };
    }

    const data = await updateNotionAssignment(
      notionApiKey,
      request.pageId,
      request.assignmentData,
    );

    if (data === null) {
      return {
        data: null,
        error: "Failed to create assignment in Notion.",
      };
    }

    return {
      data: data,
    };
  }
  console.error("Unknown action:", request.action);
  return null;
}

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  onMessage(request).then((response) => {
    sendResponse(response);
  });
  return true; // Indicates that the response is sent asynchronously
});
