
# TMS — Task Management Service

A backend microservice designed to manage task lifecycles, team execution, workflow transitions, and project-level performance tracking.

## Overview

TMS was developed as the task execution layer of a larger microservices-based product ecosystem.

The service handles task assignment, acceptance, execution, submissions, reviews, dependencies, and completion through a structured workflow engine.

Its architecture focuses on maintaining task-level accountability while enabling project teams to track execution progress and performance.

## Core Responsibilities

- Task creation, assignment, and delegation.
- Task lifecycle and workflow state management.
- Parent and subtask relationships.
- Task dependencies and blocker management.
- Work submissions and review workflows.
- Task activity tracking and audit history.
- Automatic parent-task progress synchronization.
- Project and individual performance analytics.

## Workflow Management

The service implements structured task transitions, including:

- ASSIGNED
- ACCEPTED
- IN_PROGRESS
- UNDER_REVIEW
- BLOCKED
- NEGOTIATION
- COMPLETED
- MISSED
- FAILED

Workflow actions are validated against task states and user permissions.

## Performance & Analytics

The service incorporates performance tracking mechanisms covering:

- First-Time Acceptance (FTA).
- Rework rate.
- Quality score.
- Completion rate.
- On-time delivery.
- Reliability score.

## Technical Stack

- **Runtime:** Node.js
- **Backend:** Express.js
- **Database:** MySQL
- **ORM:** Sequelize
- **API Design:** REST

## Engineering Highlights

- Transaction-based task operations and database consistency.
- Row-level locking for concurrent task operations.
- Role-based workflow permissions.
- Automated parent-task progress synchronization.
- Structured task submission and review mechanisms.
- Activity logging for task-level traceability.

## Architecture Context

TMS operates alongside IAM and PIS within the larger backend ecosystem.

- **IAM:** Identity and access management.
- **PIS:** Project registration and initiation.
- **TMS:** Task execution and project progress management.

## Project Status

**Deployment:** Inactive

Originally developed for an organizational product ecosystem. The production deployment and associated infrastructure are currently inactive.

This repository is maintained independently for engineering documentation and portfolio demonstration.

## Author

**Nitya Dixit**

Backend Engineering | Workflow Systems | Microservices
