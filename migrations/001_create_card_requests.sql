-- Migration: Create card_requests table
-- Description: Stores all card requests from customers
-- One customer can only have one card request (enforced by unique constraint)

CREATE TABLE IF NOT EXISTS card_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id VARCHAR(255) UNIQUE NOT NULL,
  
  -- Customer data
  document_type VARCHAR(10) NOT NULL,
  document_number VARCHAR(50) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  age INTEGER NOT NULL CHECK (age >= 18 AND age <= 100),
  email VARCHAR(255) NOT NULL,
  
  -- Product data
  product_type VARCHAR(20) NOT NULL CHECK (product_type = 'VISA'),
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('PEN', 'USD')),
  
  -- Status tracking
  status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING', 'PROCESSING', 'ISSUED', 'FAILED')),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0 AND attempts <= 10),
  
  -- Error tracking (for failed requests)
  last_error TEXT,
  
  -- Timestamps
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  
  -- Business rule: one customer can only request one card
  CONSTRAINT unique_customer_card UNIQUE (document_type, document_number)
);

-- Indexes for common queries
CREATE INDEX idx_card_requests_request_id ON card_requests(request_id);
CREATE INDEX idx_card_requests_status ON card_requests(status);
CREATE INDEX idx_card_requests_created_at ON card_requests(created_at DESC);
CREATE INDEX idx_card_requests_customer ON card_requests(document_type, document_number);

-- Comments
COMMENT ON TABLE card_requests IS 'Stores all card issuance requests';
COMMENT ON COLUMN card_requests.request_id IS 'Unique correlation ID for tracing';
COMMENT ON COLUMN card_requests.status IS 'Current status: PENDING, PROCESSING, ISSUED, FAILED';
COMMENT ON COLUMN card_requests.attempts IS 'Number of processing attempts';
COMMENT ON CONSTRAINT unique_customer_card ON card_requests IS 'Enforces one card per customer business rule';
