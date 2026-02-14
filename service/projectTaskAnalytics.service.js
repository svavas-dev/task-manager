const dayjs = require("dayjs");
const isoWeek = require("dayjs/plugin/isoWeek");

dayjs.extend(isoWeek);

const Task = require("../models/tasks");

exports.getProjectTaskTrendService = async (projectId) => {
  const tasks = await Task.findAll({
    where: { projectId },
    attributes: ["createdAt", "completedAt"],
    raw: true,
  });

  const totalMap = {};
  const completedMap = {};

  tasks.forEach((task) => {
    if (!task.createdAt) return;

    const createdYear = dayjs(task.createdAt).isoWeekYear();
    const createdWeek = String(dayjs(task.createdAt).isoWeek()).padStart(2, "0");

    const createdKey = `${createdYear}${createdWeek}`;

    totalMap[createdKey] = (totalMap[createdKey] || 0) + 1;

    if (task.completedAt) {
      const completedYear = dayjs(task.completedAt).isoWeekYear();
      const completedWeek = String(dayjs(task.completedAt).isoWeek()).padStart(2, "0");

      const completedKey = `${completedYear}${completedWeek}`;

      completedMap[completedKey] =
        (completedMap[completedKey] || 0) + 1;
    }
  });

  return {
    total: Object.entries(totalMap).map(([yearWeek, count]) => ({
      yearWeek,
      count,
    })),
    completed: Object.entries(completedMap).map(([yearWeek, count]) => ({
      yearWeek,
      count,
    })),
  };
};
