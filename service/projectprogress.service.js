const Task = require("../models/tasks");
const pisService = require("./external/pis.service");

/* ======================================================
   CALCULATE PROJECT PROGRESS (STATUS BASED ONLY)
====================================================== */
exports.calculateProjectProgress = async (projectId, token) => {
  try {
    /* ===============================
       1️⃣ VALIDATION
    =============================== */
    if (!projectId) {
      throw new Error("ProjectId is required");
    }

    if (!token) {
      throw new Error("Authorization token missing");
    }

    /* ===============================
       2️⃣ FETCH CSFs FROM PIS
    =============================== */
    let csfs;
    try {
      csfs = await pisService.getProjectCSFs(projectId, token);
    } catch (err) {
      console.error("❌ Failed to fetch CSFs from PIS:", err.message);
      throw new Error("Unable to fetch CSFs");
    }

    if (!Array.isArray(csfs) || csfs.length === 0) {
      return {
        overallProgress: 0,
        csfBreakdown: []
      };
    }

    /* ===============================
       3️⃣ FETCH TASKS FROM DB
    =============================== */
    const tasks = await Task.findAll({
      where: { projectId },
      raw: true
    });

    if (!tasks || tasks.length === 0) {
      return {
        overallProgress: 0,
        csfBreakdown: csfs.map(c => ({
          csfId: c.id,
          name: c.objective || c.name || "Unnamed CSF",
          weight: Number(c.weight || 0),
          progress: 0
        }))
      };
    }

    /* ===============================
       4️⃣ SEPARATE PARENTS & SUBTASKS
    =============================== */
    const parentTasks = tasks.filter(t => t.level === 0);
    const subTasks = tasks.filter(t => t.level === 1);

    /* ===============================
       5️⃣ BUILD SUBTASK MAP
    =============================== */
    const subtaskMap = {};

    subTasks.forEach(sub => {
      if (!sub.parentTaskId) return;

      const key = String(sub.parentTaskId);

      if (!subtaskMap[key]) {
        subtaskMap[key] = [];
      }

      subtaskMap[key].push(sub);
    });

    /* ===============================
       6️⃣ CALCULATE PER CSF
    =============================== */
    let totalWeightedProgress = 0;
    let csfBreakdown = [];

    for (const csf of csfs) {

      const csfId = String(csf.id);
      const weight = Number(csf.weight || 0);

      // Match parents safely
      const csfParents = parentTasks.filter(
        p => String(p.csfId) === csfId
      );

      let parentCompletions = [];

      for (const parent of csfParents) {

        const parentId = String(parent.id);
        const subtasks = subtaskMap[parentId] || [];

        let parentCompletion = 0;

        /* ===============================
           IF PARENT HAS SUBTASKS
        =============================== */
        if (subtasks.length > 0) {

          const completed = subtasks.filter(
            s => String(s.status).toUpperCase() === "COMPLETED"
          ).length;

          parentCompletion =
            (completed / subtasks.length) * 100;

        } else {

          /* ===============================
             NO SUBTASKS → USE PARENT STATUS
          =============================== */
          parentCompletion =
            String(parent.status).toUpperCase() === "COMPLETED"
              ? 100
              : 0;
        }

        parentCompletions.push(parentCompletion);
      }

      /* ===============================
         AVERAGE PARENT COMPLETION
      =============================== */
      const csfCompletion =
        parentCompletions.length > 0
          ? parentCompletions.reduce((a, b) => a + b, 0) /
            parentCompletions.length
          : 0;

      const roundedCsfCompletion =
        Number(csfCompletion.toFixed(2));

      /* ===============================
         ADD WEIGHTED CONTRIBUTION
      =============================== */
      totalWeightedProgress +=
        roundedCsfCompletion * weight;

      csfBreakdown.push({
        csfId: csfId,
        name: csf.objective || csf.name || "Unnamed CSF",
        weight,
        progress: roundedCsfCompletion
      });
    }

    /* ===============================
       7️⃣ NORMALIZE BY TOTAL WEIGHT
    =============================== */
    const totalWeight = csfs.reduce(
      (sum, c) => sum + Number(c.weight || 0),
      0
    );

    const overall =
      totalWeight > 0
        ? totalWeightedProgress / totalWeight
        : 0;

    return {
      overallProgress: Number(overall.toFixed(2)),
      csfBreakdown
    };

  } catch (err) {
    console.error("💥 PROJECT PROGRESS SERVICE ERROR:", err.message);

    return {
      overallProgress: 0,
      csfBreakdown: []
    };
  }
};