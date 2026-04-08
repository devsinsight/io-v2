-- Migration: Create issued_cards table
-- Description: Stores successfully issued cards
-- One customer can only have one issued card (enforced by unique constraint)

CREATE TABLE IF NOT EXISTS issued_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id VARCHAR(255) UNIQUE NOT NULL,
  
  -- Card data (sensitive information - should be encrypted in production)
  card_number VARCHAR(16) NOT NULL,
  expiration_date VARCHAR(7) NOT NULL,  -- Format: MM/YYYY
  cvv VARCHAR(4) NOT NULL,
  
  -- Customer reference
  document_type VARCHAR(10) NOT NULL,
  document_number VARCHAR(50) NOT NULL,
  full_name VARCHAR(255) NOT NULL,
  
  -- Product
  product_type VARCHAR(20) NOT NULL CHECK (product_type = 'VISA'),
  currency VARCHAR(3) NOT NULL CHECK (currency IN ('PEN', 'USD')),
  
  -- Timestamps
  issued_at TIMESTAMP NOT NULL DEFAULT NOW(),
  
  -- Business rule: one customer can only have one issued card
  CONSTRAINT unique_customer_issued_card UNIQUE (document_type, document_number),
  
  -- Foreign key to card_requests (conceptual - card must have a request)
  CONSTRAINT fk_card_request FOREIGN KEY (request_id) 
    REFERENCES card_requests(request_id) ON DELETE CASCADE
);

-- Indexes for common queries
CREATE INDEX idx_issued_cards_card_number ON issued_cards(card_number);
CREATE INDEX idx_issued_cards_customer ON issued_cards(document_type, document_number);
CREATE INDEX idx_issued_cards_issued_at ON issued_cards(issued_at DESC);

-- Comments
COMMENT ON TABLE issued_cards IS 'Stores successfully issued cards';
COMMENT ON COLUMN issued_cards.request_id IS 'Links to the original card request';
COMMENT ON COLUMN issued_cards.card_number IS 'Card number (should be encrypted in production)';
COMMENT ON COLUMN issued_cards.cvv IS 'Card CVV (should be encrypted in production)';
COMMENT ON CONSTRAINT unique_customer_issued_card ON issued_cards IS 'Enforces one card per customer business rule';
COMMENT ON CONSTRAINT fk_card_request ON issued_cards IS 'Ensures card has a valid request';
