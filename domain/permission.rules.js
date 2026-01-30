exports.canCreateTask = (user) => {
  if (user.role !== "TEAM_LEADER") {
    throw new Error("Only leaders can create tasks");
  }
};
