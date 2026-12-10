import { createClient } from '@supabase/supabase-js'

// 这里填你自己的 Supabase 项目信息
// 这两个值可以公开写在前端（anon/publishable key 本来就是公开的）
// 绝对不要把 service_role key / 数据库密码写在这里
const SUPABASE_URL = 'https://tnuqpcwcrqqsqkmortwt.supabase.co'
const SUPABASE_ANON_KEY = 'sb_publishable_FqlEbv7mPfFV0-rI926wTA_Hb8w6sIn'

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
