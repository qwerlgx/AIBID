# 报价系统数据库表结构设计（MVP 版本）


## 一、设计原则

- 与《architecture-and-mvp.md》保持一一对应，覆盖第一期 MVP 全流程
- 尽量简洁，优先支持“PS → 解析 → 报价 → 报价单 → 开标记录”闭环
- 采用通用字段（创建时间、更新时间、软删除等），满足审计需求
- 兼顾后续扩展（权限细化、更多分析维度），不做过度前期优化

默认使用 PostgreSQL，主键类型为 `BIGSERIAL`（或 `UUID`，此处采用整型自增方便说明）。

通用字段建议：

- `id`：主键
- `created_at`：创建时间
- `created_by`：创建人 ID
- `updated_at`：更新时间
- `updated_by`：更新人 ID
- `is_deleted`：是否软删除（0 否 / 1 是）


## 二、核心实体与关系概览

### 1. 用户与权限相关

- `sys_user`：用户表（MVP 必须）
- `sys_role`：角色表（可用于后续权限细化）
- `sys_user_role`：用户与角色关联表

### 2. 单价库相关

- `price_category`：单价分类表
- `price_item`：单价条目表（MVP 必须）

### 3. 项目与报价相关

- `project`：项目主表（MVP 必须）
- `quotation_version`：项目下的报价版本（MVP 必须）
- `quotation_item`：报价明细行（MVP 必须）

### 4. 文件与 AI 解析相关

- `ps_file`：项目 PS 文档及相关文件记录（MVP 必须）
- `ps_parse_result`：AI 解析结果（结构化信息快照）

### 5. 报价单与历史记录相关

- `quotation_document`：生成的正式报价单文件记录（MVP 必须）
- `bid_result`：开标结果记录（MVP 必须）

### 6. 辅助/字典表（可选，视实际需要）

- `dict_tax_rate`：税率配置
- `dict_project_type`、`dict_customer_industry` 等：项目类型、行业等字典

MVP 阶段可以先使用简单枚举/字符串字段，字典表可留作后续优化。


## 三、详细表结构设计

以下为各核心表的字段设计说明，类型以 PostgreSQL 为例，可按实际情况微调。

### 3.1 用户表 `sys_user`

用于登录和记录数据创建/更新人。

| 字段名       | 类型             | 约束                  | 说明                           |
|--------------|------------------|-----------------------|--------------------------------|
| id           | BIGSERIAL        | PK                    | 用户 ID                        |
| username     | VARCHAR(50)      | UNIQUE, NOT NULL      | 登录账号                       |
| password_hash| VARCHAR(255)     | NOT NULL              | 密码哈希                       |
| real_name    | VARCHAR(50)      |                       | 真实姓名                       |
| email        | VARCHAR(100)     |                       | 邮箱                           |
| mobile       | VARCHAR(20)      |                       | 手机号                         |
| status       | SMALLINT         | NOT NULL, DEFAULT 1   | 状态：1 启用 / 0 禁用          |
| last_login_at| TIMESTAMP        |                       | 最近登录时间                   |
| created_at   | TIMESTAMP        | NOT NULL              | 创建时间                       |
| created_by   | BIGINT           |                       | 创建人 ID                      |
| updated_at   | TIMESTAMP        |                       | 更新时间                       |
| updated_by   | BIGINT           |                       | 更新人 ID                      |
| is_deleted   | SMALLINT         | NOT NULL, DEFAULT 0   | 软删除标记                     |


### 3.2 角色表 `sys_role` 与用户角色表 `sys_user_role`

第一期权限可以简单，但表结构先预留，避免后面大改。

`sys_role`：

| 字段名     | 类型        | 约束                  | 说明                       |
|------------|-------------|-----------------------|----------------------------|
| id         | BIGSERIAL   | PK                    | 角色 ID                    |
| code       | VARCHAR(50) | UNIQUE, NOT NULL      | 角色编码（ADMIN/USER 等）  |
| name       | VARCHAR(50) | NOT NULL              | 角色名称                   |
| remark     | VARCHAR(255)|                       | 备注                       |
| created_at | TIMESTAMP   | NOT NULL              | 创建时间                   |
| created_by | BIGINT      |                       | 创建人 ID                  |
| updated_at | TIMESTAMP   |                       | 更新时间                   |
| updated_by | BIGINT      |                       | 更新人 ID                  |
| is_deleted | SMALLINT    | NOT NULL, DEFAULT 0   | 软删除标记                 |

`sys_user_role`：

| 字段名   | 类型      | 约束                      | 说明        |
|----------|-----------|---------------------------|-------------|
| id       | BIGSERIAL | PK                        | 记录 ID     |
| user_id  | BIGINT    | FK → sys_user(id)         | 用户 ID     |
| role_id  | BIGINT    | FK → sys_role(id)         | 角色 ID     |
| created_at | TIMESTAMP | NOT NULL                | 创建时间    |


### 3.3 单价分类表 `price_category`

用于对单价项做分组，例如“人力-研发”“人力-运维”“差旅费用”等。

| 字段名     | 类型         | 约束                    | 说明                               |
|------------|--------------|-------------------------|------------------------------------|
| id         | BIGSERIAL    | PK                      | 分类 ID                            |
| parent_id  | BIGINT       | FK → price_category(id) | 父分类 ID（顶级为 NULL）          |
| code       | VARCHAR(50)  | UNIQUE, NOT NULL        | 分类编码                           |
| name       | VARCHAR(100) | NOT NULL                | 分类名称                           |
| sort_order | INT          | NOT NULL, DEFAULT 0     | 排序字段                           |
| created_at | TIMESTAMP    | NOT NULL                | 创建时间                           |
| created_by | BIGINT       |                         | 创建人 ID                          |
| updated_at | TIMESTAMP    |                         | 更新时间                           |
| updated_by | BIGINT       |                         | 更新人 ID                          |
| is_deleted | SMALLINT     | NOT NULL, DEFAULT 0     | 软删除标记                         |


### 3.4 单价条目表 `price_item`

报价时会从这里取单价。

| 字段名          | 类型          | 约束                          | 说明                                        |
|-----------------|---------------|-------------------------------|---------------------------------------------|
| id              | BIGSERIAL     | PK                            | 单价项 ID                                   |
| category_id     | BIGINT        | FK → price_category(id)       | 所属分类                                    |
| code            | VARCHAR(50)   | UNIQUE                        | 单价编码（可选）                            |
| name            | VARCHAR(200)  | NOT NULL                      | 单价名称（例：高级开发工程师）             |
| unit            | VARCHAR(50)   | NOT NULL                      | 计量单位（人天、人月、套、次等）           |
| price_excl_tax  | NUMERIC(18,2) | NOT NULL                      | 不含税单价                                  |
| price_incl_tax  | NUMERIC(18,2) |                               | 含税单价（可选，若为空按税率计算）         |
| tax_rate        | NUMERIC(5,2)  |                               | 税率（%），为空则使用系统默认              |
| effective_from  | DATE          | NOT NULL                      | 生效日期                                    |
| effective_to    | DATE          |                               | 失效日期（可为空表示长期有效）             |
| status          | SMALLINT      | NOT NULL, DEFAULT 1           | 状态：1 启用 / 0 停用                       |
| description     | VARCHAR(500)  |                               | 适用范围说明                                |
| created_at      | TIMESTAMP     | NOT NULL                      | 创建时间                                    |
| created_by      | BIGINT        |                               | 创建人 ID                                   |
| updated_at      | TIMESTAMP     |                               | 更新时间                                    |
| updated_by      | BIGINT        |                               | 更新人 ID                                   |
| is_deleted      | SMALLINT      | NOT NULL, DEFAULT 0           | 软删除标记                                  |


### 3.5 项目表 `project`

作为整个报价和投标的主索引。

| 字段名          | 类型           | 约束                      | 说明                                   |
|-----------------|----------------|---------------------------|----------------------------------------|
| id              | BIGSERIAL      | PK                        | 项目 ID                                |
| project_code    | VARCHAR(50)    | UNIQUE                    | 项目编号（内部编号，可选）            |
| name            | VARCHAR(200)   | NOT NULL                  | 项目名称                               |
| customer_name   | VARCHAR(200)   | NOT NULL                  | 客户名称                               |
| customer_industry | VARCHAR(100) |                           | 客户行业（可做字典）                   |
| tender_no       | VARCHAR(100)   |                           | 招标编号                               |
| project_type    | VARCHAR(50)    |                           | 项目类型（软件开发/运维等，可做字典） |
| owner_id        | BIGINT         | FK → sys_user(id)         | 负责人 ID                              |
| period_start    | DATE           |                           | 项目开始日期（可来自 AI 或人工维护）   |
| period_end      | DATE           |                           | 项目结束日期                            |
| status          | SMALLINT       | NOT NULL, DEFAULT 0       | 状态：0 立项 / 1 报价中 / 2 已提交等   |
| description     | VARCHAR(1000)  |                           | 备注/项目描述                           |
| created_at      | TIMESTAMP      | NOT NULL                  | 创建时间                               |
| created_by      | BIGINT         |                           | 创建人 ID                              |
| updated_at      | TIMESTAMP      |                           | 更新时间                               |
| updated_by      | BIGINT         |                           | 更新人 ID                              |
| is_deleted      | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                             |


### 3.6 报价版本表 `quotation_version`

一个项目可以有多个报价版本。

| 字段名          | 类型           | 约束                      | 说明                                        |
|-----------------|----------------|---------------------------|---------------------------------------------|
| id              | BIGSERIAL      | PK                        | 报价版本 ID                                 |
| project_id      | BIGINT         | FK → project(id)         | 所属项目 ID                                 |
| version_no      | VARCHAR(50)    | NOT NULL                  | 版本号（例：V1、V2，或自动生成）           |
| name            | VARCHAR(200)   |                           | 版本名称（例：技术方案一报价）             |
| status          | SMALLINT       | NOT NULL, DEFAULT 0       | 0 草稿 / 1 已确认 / 2 作废                  |
| total_amount_excl_tax | NUMERIC(18,2) |                       | 总金额（不含税）                            |
| total_amount_incl_tax | NUMERIC(18,2) |                       | 总金额（含税）                              |
| tax_rate        | NUMERIC(5,2)   |                           | 本版本整体税率（%）                         |
| currency        | VARCHAR(10)    | DEFAULT 'CNY'             | 币种                                       |
| remark          | VARCHAR(1000)  |                           | 备注                                       |
| confirmed_at    | TIMESTAMP      |                           | 确认时间                                    |
| confirmed_by    | BIGINT         | FK → sys_user(id)         | 确认人                                     |
| created_at      | TIMESTAMP      | NOT NULL                  | 创建时间                                   |
| created_by      | BIGINT         |                           | 创建人 ID                                  |
| updated_at      | TIMESTAMP      |                           | 更新时间                                   |
| updated_by      | BIGINT         |                           | 更新人 ID                                  |
| is_deleted      | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                                 |


### 3.7 报价明细表 `quotation_item`

具体到每一行报价内容（人员角色、数量、单价、小计等）。

| 字段名            | 类型           | 约束                      | 说明                                           |
|-------------------|----------------|---------------------------|------------------------------------------------|
| id                | BIGSERIAL      | PK                        | 报价明细 ID                                    |
| quotation_version_id | BIGINT      | FK → quotation_version(id)| 所属报价版本                                   |
| line_no           | INT            | NOT NULL                  | 行号（排序用）                                 |
| price_item_id     | BIGINT         | FK → price_item(id)       | 对应的单价项（可为空，表示自定义行）          |
| item_name         | VARCHAR(200)   | NOT NULL                  | 项目名称（显示用，可复制自 price_item.name）  |
| role_name         | VARCHAR(100)   |                           | 人员角色名称（可选）                           |
| unit              | VARCHAR(50)    | NOT NULL                  | 单位（人天、人月、套等）                      |
| quantity          | NUMERIC(18,2)  | NOT NULL, DEFAULT 0       | 数量（如人月数、人天数、设备数量等）          |
| unit_price_excl_tax | NUMERIC(18,2)| NOT NULL, DEFAULT 0       | 不含税单价                                     |
| unit_price_incl_tax | NUMERIC(18,2)|                           | 含税单价                                       |
| discount_rate     | NUMERIC(5,2)   | DEFAULT 0                 | 折扣率（%）                                    |
| subtotal_excl_tax | NUMERIC(18,2)  |                           | 小计（不含税）                                 |
| subtotal_incl_tax | NUMERIC(18,2)  |                           | 小计（含税）                                   |
| is_manual         | SMALLINT       | NOT NULL, DEFAULT 0       | 是否人工添加/修改（0 系统生成 / 1 人工）      |
| remark            | VARCHAR(500)   |                           | 行备注                                         |
| created_at        | TIMESTAMP      | NOT NULL                  | 创建时间                                       |
| created_by        | BIGINT         |                           | 创建人 ID                                      |
| updated_at        | TIMESTAMP      |                           | 更新时间                                       |
| updated_by        | BIGINT         |                           | 更新人 ID                                      |
| is_deleted        | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                                     |


### 3.8 PS 文件表 `ps_file`

记录上传的招标文件（PS）及相关信息。

| 字段名         | 类型           | 约束                      | 说明                                     |
|----------------|----------------|---------------------------|------------------------------------------|
| id             | BIGSERIAL      | PK                        | 文件 ID                                  |
| project_id     | BIGINT         | FK → project(id)         | 所属项目                                 |
| file_name      | VARCHAR(255)   | NOT NULL                  | 原始文件名                               |
| file_type      | VARCHAR(50)    |                           | 文件类型（PDF/WORD 等）                 |
| storage_path   | VARCHAR(500)   | NOT NULL                  | 存储路径（或对象存储的 key）            |
| file_size      | BIGINT         |                           | 文件大小（字节）                         |
| uploaded_by    | BIGINT         | FK → sys_user(id)         | 上传人 ID                                |
| uploaded_at    | TIMESTAMP      | NOT NULL                  | 上传时间                                 |
| status         | SMALLINT       | NOT NULL, DEFAULT 0       | 0 已上传 / 1 已解析 / 2 解析失败        |
| remark         | VARCHAR(500)   |                           | 备注                                     |
| created_at     | TIMESTAMP      | NOT NULL                  | 创建时间                                 |
| created_by     | BIGINT         |                           | 创建人 ID                                |
| updated_at     | TIMESTAMP      |                           | 更新时间                                 |
| updated_by     | BIGINT         |                           | 更新人 ID                                |
| is_deleted     | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                               |


### 3.9 AI 解析结果表 `ps_parse_result`

保存某次解析的结构化结果快照，支持后续查看与对比。

| 字段名            | 类型           | 约束                      | 说明                                            |
|-------------------|----------------|---------------------------|-------------------------------------------------|
| id                | BIGSERIAL      | PK                        | 解析记录 ID                                     |
| project_id        | BIGINT         | FK → project(id)         | 所属项目                                       |
| ps_file_id        | BIGINT         | FK → ps_file(id)         | 对应的 PS 文件                                 |
| status            | SMALLINT       | NOT NULL, DEFAULT 0       | 0 解析中 / 1 成功 / 2 失败                     |
| model_name        | VARCHAR(100)   |                           | 使用的大模型/服务名称                          |
| error_message     | VARCHAR(1000)  |                           | 失败原因（如有）                               |
| raw_text_excerpt  | TEXT           |                           | 文本摘要/片段（可选，用于调试与回溯）         |
| result_json       | JSONB          |                           | 解析结果 JSON（完整结构化内容）               |
| project_period_json | JSONB        |                           | 项目周期结构（如起止时间、维保期等）          |
| staff_plan_json   | JSONB          |                           | 人员需求结构（角色、数量、人月数等）          |
| service_scope_json| JSONB          |                           | 服务范围与工作内容结构                         |
| created_at        | TIMESTAMP      | NOT NULL                  | 创建时间                                       |
| created_by        | BIGINT         |                           | 创建人 ID                                      |
| updated_at        | TIMESTAMP      |                           | 更新时间                                       |
| updated_by        | BIGINT         |                           | 更新人 ID                                      |
| is_deleted        | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                                     |

> 前端实际使用时，可以从 `staff_plan_json`、`project_period_json` 等字段中读取数据，并允许用户修改后再写入报价相关表。


### 3.10 报价单文件记录表 `quotation_document`

记录每一次生成的正式报价单文件。

| 字段名            | 类型           | 约束                      | 说明                                           |
|-------------------|----------------|---------------------------|------------------------------------------------|
| id                | BIGSERIAL      | PK                        | 报价单文件记录 ID                              |
| project_id        | BIGINT         | FK → project(id)         | 项目 ID                                       |
| quotation_version_id | BIGINT      | FK → quotation_version(id)| 对应的报价版本                                |
| file_name         | VARCHAR(255)   | NOT NULL                  | 报价单文件名                                  |
| storage_path      | VARCHAR(500)   | NOT NULL                  | 文件存储路径或对象存储 key                    |
| file_type         | VARCHAR(20)    | NOT NULL                  | 文件类型（PDF/WORD 等）                       |
| generated_at      | TIMESTAMP      | NOT NULL                  | 生成时间                                      |
| generated_by      | BIGINT         | FK → sys_user(id)         | 生成人 ID                                     |
| total_amount_excl_tax | NUMERIC(18,2)|                         | 生成时的总额（不含税，快照）                  |
| total_amount_incl_tax | NUMERIC(18,2)|                         | 生成时的总额（含税，快照）                    |
| created_at        | TIMESTAMP      | NOT NULL                  | 创建时间                                      |
| created_by        | BIGINT         |                           | 创建人 ID                                     |
| updated_at        | TIMESTAMP      |                           | 更新时间                                      |
| updated_by        | BIGINT         |                           | 更新人 ID                                     |
| is_deleted        | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                                    |


### 3.11 开标结果表 `bid_result`

用于记录开标结果和简单失败原因。

| 字段名           | 类型           | 约束                      | 说明                                             |
|------------------|----------------|---------------------------|--------------------------------------------------|
| id               | BIGSERIAL      | PK                        | 开标结果 ID                                      |
| project_id       | BIGINT         | FK → project(id)         | 项目 ID                                         |
| quotation_version_id | BIGINT     | FK → quotation_version(id)| 对应的报价版本                                  |
| result_status    | SMALLINT       | NOT NULL                  | 0 未开标 / 1 中标 / 2 未中标 / 3 流标 / 4 取消  |
| bid_amount       | NUMERIC(18,2)  |                           | 实际中标金额（如有）                             |
| competitor_count | INT            |                           | 竞争对手数量（可选）                             |
| main_competitors | VARCHAR(500)   |                           | 主要竞争对手名称（逗号分隔或 JSON）             |
| reason           | VARCHAR(1000)  |                           | 失败原因或其他备注                               |
| open_time        | TIMESTAMP      |                           | 开标时间                                         |
| created_at       | TIMESTAMP      | NOT NULL                  | 创建时间                                         |
| created_by       | BIGINT         |                           | 创建人 ID                                        |
| updated_at       | TIMESTAMP      |                           | 更新时间                                         |
| updated_by       | BIGINT         |                           | 更新人 ID                                        |
| is_deleted       | SMALLINT       | NOT NULL, DEFAULT 0       | 软删除标记                                       |


### 3.12 税率字典表 `dict_tax_rate`（可选）

用于统一管理税率。

| 字段名     | 类型         | 约束           | 说明                   |
|------------|--------------|----------------|------------------------|
| id         | BIGSERIAL    | PK             | 记录 ID                |
| name       | VARCHAR(100) | NOT NULL       | 名称（例：标准税率）   |
| rate       | NUMERIC(5,2) | NOT NULL       | 税率（%）              |
| is_default | SMALLINT     | NOT NULL, DEFAULT 0 | 是否默认           |
| created_at | TIMESTAMP    | NOT NULL       | 创建时间               |
| created_by | BIGINT       |                | 创建人 ID              |
| updated_at | TIMESTAMP    |                | 更新时间               |
| updated_by | BIGINT       |                | 更新人 ID              |
| is_deleted | SMALLINT     | NOT NULL, DEFAULT 0 | 软删除标记       |


## 四、索引与约束建议

- 主外键约束：
  - 所有 `*_id` 字段与主表保持 FK 关系，保证数据一致性。
- 常用查询索引：
  - `project(project_code, customer_name, status, owner_id)`
  - `quotation_version(project_id, status)`
  - `quotation_item(quotation_version_id)`
  - `ps_file(project_id, status)`
  - `ps_parse_result(project_id, ps_file_id, status)`
  - `quotation_document(project_id, quotation_version_id)`
  - `bid_result(project_id, result_status)`
- 软删除过滤：
  - 所有表的查询语句应默认加 `is_deleted = 0` 条件。


## 五、与 MVP 功能的映射

- 登录与基础用户管理
  - `sys_user`、`sys_role`、`sys_user_role`
- 单价库管理
  - `price_category`、`price_item`
- 项目与报价版本
  - `project`、`quotation_version`、`quotation_item`
- PS 上传与 AI 解析
  - `ps_file`、`ps_parse_result`
- 报价单生成与历史记录
  - `quotation_document`
- 开标结果与简单分析
  - `bid_result`
- 税率与配置（可后续）
  - `dict_tax_rate`

基于本设计，可以直接推导出迁移脚本（Flyway/Liquibase）或手写 SQL，用于初始化数据库结构。后续如需扩展更多维度的分析，只需在此基础上增加维度字段或统计表，无需破坏现有主流程结构。

