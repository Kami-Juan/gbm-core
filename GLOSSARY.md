# GBM Core

Desktop ERP for a small architectural firm. This glossary fixes the vocabulary shared by the code and the interface.

## Language

**Seeded Admin**:
The single account created by the seed script with full system access. It is the only account allowed to manage users, roles, and permissions.
_Avoid_: Superuser, root, superadmin

**Admin Role**:
The system Role assigned to the Seeded Admin. It cannot be created, edited, renamed, or deleted from the application.
_Avoid_: Superuser role

**User**:
A person who signs in with a username and password. A User is assigned a Role and is either active or inactive.
_Avoid_: Account, member, employee

**Username**:
The unique, lowercase identifier a User types to sign in. It is assigned by the Seeded Admin and is never reused, even after the User is deactivated.
_Avoid_: Login, handle, account name

**Display Name**:
The full name shown in the interface and used to derive avatar initials. It is not used to sign in.
_Avoid_: Full name, real name

**Role**:
A named bundle of Permissions. Roles are data: the Seeded Admin can create, rename, and edit them, and choose which Permissions they grant.
_Avoid_: Profile, group, team

**Permission**:
A single allowed action, identified by module and action (for example `users:create`). Permissions are defined in code; Roles grant them to Users.
_Avoid_: Privilege, capability, right

**Client**:
The person or organization that commissions a Project. A Client has contact details and may have many Projects over time.
_Avoid_: Customer, company, account

**Project**:
An architectural work commissioned by a Client. It has an address, a status, and optional start and end dates.
_Avoid_: Job, order, contract

**Project Status**:
One of `draft`, `active`, `on_hold`, `completed`, or `cancelled`. It describes the Project's life cycle, not its data.
_Avoid_: State, phase

**Password Reset**:
An action where the Seeded Admin sets a new password for a User. The User must choose a different password on the next sign-in.
_Avoid_: Password recovery, forgot password

**Active / Inactive User**:
An active User can sign in; an inactive User cannot. Deactivation is the supported way to remove a User's access.
_Avoid_: Disabled, banned, deleted
