-- Create custom types
CREATE TYPE user_role AS ENUM ('admin', 'analyst', 'receptionist');
CREATE TYPE sample_status AS ENUM ('received', 'in_analysis', 'completed', 'archived');

-- Create Profiles table
CREATE TABLE IF NOT EXISTS profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT NOT NULL,
  role user_role DEFAULT 'analyst',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create Cases table
CREATE TABLE IF NOT EXISTS cases (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  case_number TEXT UNIQUE NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create Samples table
CREATE TABLE IF NOT EXISTS samples (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  case_id UUID REFERENCES cases(id) ON DELETE CASCADE,
  sample_code TEXT UNIQUE NOT NULL,
  sample_type TEXT NOT NULL,
  status sample_status DEFAULT 'received',
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE samples ENABLE ROW LEVEL SECURITY;