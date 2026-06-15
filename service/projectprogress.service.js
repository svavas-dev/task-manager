const Task = require("../models/tasks");
const pisService = require("./external/pis.service");

exports.calculateProjectProgress = async (projectId, token) => {
  try {
    if (!projectId) throw new Error("ProjectId required");
    if (!token) throw new Error("Auth token required");

    /* ===============================
       1️⃣ GET CSFs
    =============================== */
    const csfs = await pisService.getProjectCSFs(projectId, token);

    if (!Array.isArray(csfs) || csfs.length === 0) {
      return { overallProgress: 0, csfBreakdown: [] };
    }

    /* ===============================
       2️⃣ GET ALL LEVEL 0 TASKS
    =============================== */
    const parentTasks = await Task.findAll({
      where: {
        projectId,
        level: 0
      },
      raw: true
    });

    if (!parentTasks.length) {
      return {
        overallProgress: 0,
        csfBreakdown: csfs.map(c => ({
          csfId: c.id,
          name: c.objective || c.name,
          weight: Number(c.weight || 0),
          progress: 0
        }))
      };
    }

    /* ===============================
       3️⃣ CALCULATE CSF PROGRESS
    =============================== */
    let totalWeightedProgress = 0;
    const totalWeight = csfs.reduce(
      (sum, c) => sum + Number(c.weight || 0),
      0
    );

    const csfBreakdown = csfs.map(csf => {

      const csfId = String(csf.id);
      const weight = Number(csf.weight || 0);

      const csfParents = parentTasks.filter(
        t => String(t.csfId) === csfId
      );

      const totalParents = csfParents.length;

      const completedParents = csfParents.filter(
        t => String(t.status).toUpperCase() === "COMPLETED"
      ).length;

      const csfProgress =
        totalParents > 0
          ? (completedParents / totalParents) * 100
          : 0;

      const rounded = Number(csfProgress.toFixed(2));

      totalWeightedProgress += rounded * weight;

      return {
        csfId,
        name: csf.objective || csf.name,
        weight,
        progress: rounded
      };
    });

    /* ===============================
       4️⃣ OVERALL PROJECT PROGRESS
    =============================== */
    const overall =
      totalWeight > 0
        ? totalWeightedProgress / totalWeight
        : 0;

    return {
      overallProgress: Number(overall.toFixed(2)),
      csfBreakdown
    };

  } catch (err) {
    console.error("PROJECT PROGRESS ERROR:", err.message);
    return { overallProgress: 0, csfBreakdown: [] };
  }
};

exports.getCSFCompletionRate = async (
  projectId,
  token
) => {

  const csfs =
    await pisService.getProjectCSFs(
      projectId,
      token
    );

  if (!csfs?.length) {
    return {
      totalCsfs: 0,
      completedCsfs: 0,
      completionRate: 0
    };
  }

  const parentTasks =
    await Task.findAll({
      where: {
        projectId,
        level: 0
      },
      raw: true
    });

  let completedCsfs = 0;

  csfs.forEach(csf => {

    const tasks =
      parentTasks.filter(
        t =>
          String(t.csfId) ===
          String(csf.id)
      );

    if (!tasks.length) {
      return;
    }

    const allCompleted =
      tasks.every(
        t =>
          t.status ===
          "COMPLETED"
      );

    if (allCompleted) {
      completedCsfs++;
    }
  });

  return {
    totalCsfs: csfs.length,
    completedCsfs,
    completionRate:
      Number(
        (
          (completedCsfs /
            csfs.length) *
          100
        ).toFixed(2)
      )
  };
};