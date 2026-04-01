exports.canCreateTask = (user) => {
  if (user.role !== "LEADERER") {
    throw new Error("Only leaders can create tasks");
  }
};
